import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { hashToken, newToken, requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { enabledProviders, makeAuth } from '../lib/better-auth.js'
import { canLink, membersForTokens, readTokens } from '../lib/device.js'

// 간편 로그인 (12단계). 서비스의 신원은 참여 토큰이고, 소셜 계정은 그 참여 정보에 '연결'된다.
//
// [지금 기기를 계정에 연결]  화면 POST /ticket → GET /start?provider&h → (카카오/구글) → Better Auth 콜백
//                            → GET /finish?h → members.user_id 연결 → 화면 /?account=linked
// [다른 기기에서 불러오기]   화면 GET /start?provider → (카카오/구글) → Better Auth 콜백 → GET /finish?h
//                            → 그 계정의 공간을 찾아 일회용 코드 → 화면 /?account=restore&code=…
//                            → 화면 POST /redeem {code} → 이 기기용 새 참여 토큰
// 참여 토큰은 주소창에 싣지 않는다(일회용 코드만). 연결이 끝나면 Better Auth 세션은 바로 지운다.

const TICKET_MS = 10 * 60 * 1000 // 로그인 시작~끝 허용 시간
const CODE_MS = 5 * 60 * 1000 // 화면으로 돌아온 뒤 코드를 토큰으로 바꾸는 허용 시간

const account = new Hono()

function webUrl(c, query) {
  return `${c.env.WEB_URL}/?${query}`
}

// 쿠키를 그대로 넘기며 다른 주소로 보낸다
function redirectWithCookies(location, ...responses) {
  const headers = new Headers({ Location: location })
  for (const r of responses) {
    if (!r) continue
    const cookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : []
    for (const v of cookies) headers.append('Set-Cookie', v)
  }
  return new Response(null, { status: 302, headers })
}

account.get('/providers', (c) => c.json({ providers: enabledProviders(c.env) }))

// 지금 기기의 참여 정보가 계정에 연결돼 있는지
account.get('/me', requireMember, async (c) => c.json(await accountView(c.env.DB, c.get('member'))))

export async function accountView(db, member) {
  if (!member.user_id) return { linked: false, provider: null, name: null }
  const row = await db
    .prepare('SELECT a.providerId AS provider, u.name AS name FROM account a JOIN "user" u ON u.id = a.userId WHERE a.userId = ? LIMIT 1')
    .bind(member.user_id)
    .first()
  return { linked: true, provider: row?.provider ?? null, name: row?.name ?? null }
}

// 1) 지금 기기를 연결하려고 할 때: 일회용 표를 만든다(참여 토큰이 필요한 단계는 여기뿐)
account.post('/ticket', requireMember, async (c) => {
  const { provider } = await readJson(c)
  if (!enabledProviders(c.env).includes(provider)) return fail(c, 400, 'PROVIDER_OFF', '지금은 이 방법으로 로그인할 수 없어요.')
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO auth_handoffs (id, kind, member_id, created_at) VALUES (?, ?, ?, ?)')
    .bind(id, 'link', c.get('member').id, getNow(c))
    .run()
  return c.json({ url: `${c.env.BETTER_AUTH_URL}/api/account/start?provider=${provider}&h=${id}` })
})

// 2) 로그인 시작: 브라우저가 이 주소로 '이동'한다(그래야 Better Auth의 상태 쿠키가 이 주소에 저장된다)
account.get('/start', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const provider = c.req.query('provider')
  if (!enabledProviders(c.env).includes(provider)) return c.redirect(webUrl(c, 'account=error'))
  let id = c.req.query('h')
  if (id) {
    const h = await db.prepare('SELECT * FROM auth_handoffs WHERE id = ?').bind(id).first()
    if (!h || h.kind !== 'link' || h.used_at || now - h.created_at > TICKET_MS) return c.redirect(webUrl(c, 'account=error'))
  } else {
    // 다른 기기에서 불러오기
    id = crypto.randomUUID()
    await db.prepare('INSERT INTO auth_handoffs (id, kind, created_at) VALUES (?, ?, ?)').bind(id, 'restore', now).run()
  }
  const auth = makeAuth(c.env)
  const res = await auth.api.signInSocial({
    body: {
      provider,
      callbackURL: `${c.env.BETTER_AUTH_URL}/api/account/finish?h=${id}`,
      errorCallbackURL: webUrl(c, 'account=error'),
    },
    headers: c.req.raw.headers,
    asResponse: true,
  })
  const data = await res.clone().json()
  if (!data?.url) return c.redirect(webUrl(c, 'account=error'))
  return redirectWithCookies(data.url, res)
})

// 연결·불러오기 마무리(로그인 끝 / 개발용 가짜 로그인이 함께 쓴다). 화면으로 보낼 주소를 돌려준다.
export async function completeHandoff(c, handoffId, userId) {
  const db = c.env.DB
  const now = getNow(c)
  const h = await db.prepare('SELECT * FROM auth_handoffs WHERE id = ?').bind(handoffId).first()
  if (!h || h.used_at || now - h.created_at > TICKET_MS || h.kind === 'code') return webUrl(c, 'account=error')
  const used = await db.prepare('UPDATE auth_handoffs SET used_at = ?, user_id = ? WHERE id = ? AND used_at IS NULL').bind(now, userId, h.id).run()
  if (used.meta.changes === 0) return webUrl(c, 'account=error')

  if (h.kind === 'link') {
    const member = await db.prepare('SELECT * FROM members WHERE id = ?').bind(h.member_id).first()
    if (!member) return webUrl(c, 'account=error')
    // 이미 다른 계정에 묶였거나, 같은 공간의 상대가 같은 계정을 쓰거나(두 사람을 한 계정으로 섞지 않음),
    // 계정의 사이가 이미 5개면 연결하지 않는다
    const check = await canLink(db, member, userId)
    if (check === 'other_account') return webUrl(c, 'account=already_linked')
    if (check === 'partner_account') return webUrl(c, 'account=partner_account')
    if (check === 'limit') return webUrl(c, 'account=limit')
    if (check === 'ok') await db.prepare('UPDATE members SET user_id = ? WHERE id = ?').bind(userId, member.id).run()
    return webUrl(c, 'account=linked')
  }

  // restore: 이 계정에 묶인 사이가 하나라도 있으면 일회용 코드(토큰은 /redeem에서 사이마다 발급)
  const member = await db.prepare('SELECT id FROM members WHERE user_id = ? ORDER BY joined_at DESC LIMIT 1').bind(userId).first()
  if (!member) return webUrl(c, 'account=none')
  const code = crypto.randomUUID()
  await db.prepare('INSERT INTO auth_handoffs (id, kind, member_id, user_id, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(code, 'code', member.id, userId, now)
    .run()
  return webUrl(c, `account=restore&code=${code}`)
}

// 3) 로그인 끝: Better Auth가 세션을 만든 뒤 이리로 보낸다
account.get('/finish', async (c) => {
  const auth = makeAuth(c.env)
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session?.user) return c.redirect(webUrl(c, 'account=error'))
  const location = await completeHandoff(c, c.req.query('h'), session.user.id)
  // 서비스는 참여 토큰을 쓰므로 Better Auth 세션은 바로 지운다(쿠키도 지움)
  const out = await auth.api.signOut({ headers: c.req.raw.headers, asResponse: true }).catch(() => null)
  return redirectWithCookies(location, out)
})

// 4) 다른 기기: 일회용 코드 → 이 계정에 묶인 사이마다 이 기기용 새 참여 토큰(여러 사이).
// 기기가 이미 가진 사이(deviceTokens)는 건너뛴다.
account.post('/redeem', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const body = await readJson(c)
  const { code } = body
  if (typeof code !== 'string') return fail(c, 400, 'INVALID_CODE', '로그인을 다시 시도해 주세요.')
  const h = await db.prepare("SELECT * FROM auth_handoffs WHERE id = ? AND kind = 'code'").bind(code).first()
  if (!h || h.used_at || now - h.created_at > CODE_MS) return fail(c, 400, 'INVALID_CODE', '로그인을 다시 시도해 주세요.')
  const used = await db.prepare('UPDATE auth_handoffs SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now, code).run()
  if (used.meta.changes === 0) return fail(c, 400, 'INVALID_CODE', '로그인을 다시 시도해 주세요.')
  const held = new Set((await membersForTokens(db, readTokens(body.deviceTokens))).filter(Boolean).map((m) => m.id))
  const { results } = await db
    .prepare('SELECT id, space_id FROM members WHERE user_id = ? ORDER BY joined_at DESC')
    .bind(h.user_id)
    .all()
  const tokens = []
  for (const m of results) {
    if (held.has(m.id)) continue
    const token = newToken()
    await db.prepare('INSERT INTO member_tokens (token_hash, member_id, created_at) VALUES (?, ?, ?)')
      .bind(await hashToken(token), m.id, now)
      .run()
    tokens.push({ token, spaceId: m.space_id })
  }
  return c.json({ tokens })
})

// 로그인 직후 "이 기기의 다른 사이도 계정에 묶을까요?"에서 고른 사이만 묶는다.
// 자동으로 묶지 않는다(기기를 여럿이 같이 쓰는 경우 대비). 요청 토큰(이미 계정에 묶인 사이)의 계정에
// 본문 tokens의 사이를 묶는다. 두 토큰을 모두 가진 기기만 할 수 있다.
account.post('/link-device', requireMember, async (c) => {
  const db = c.env.DB
  const userId = c.get('member').user_id
  if (!userId) return fail(c, 403, 'NOT_LINKED', '먼저 로그인해 주세요.')
  const { tokens: raw } = await readJson(c)
  const members = await membersForTokens(db, readTokens(raw))
  const results = []
  for (const [i, m] of members.entries()) {
    if (!m) {
      results.push({ i, result: 'gone' })
      continue
    }
    const check = await canLink(db, m, userId)
    if (check === 'ok') await db.prepare('UPDATE members SET user_id = ? WHERE id = ? AND user_id IS NULL').bind(userId, m.id).run()
    results.push({ i, result: check === 'ok' ? 'linked' : check })
  }
  return c.json({ results })
})

// 이 기기에서 나가기 / 로그아웃: 지금 기기의 토큰만 끊는다(다른 기기와 상대는 그대로).
// 처음 기기의 토큰(members.token_hash)이면 아무도 모르는 값으로 바꿔 끊는다.
// 다시 들어오는 길: 로그인(계정 연결한 사람), 상대의 '다시 초대하기', 내 열쇠 코드.
account.post('/logout', requireMember, async (c) => {
  const db = c.env.DB
  const hash = c.get('tokenHash')
  const del = await db.prepare('DELETE FROM member_tokens WHERE token_hash = ?').bind(hash).run()
  if (del.meta.changes === 0) {
    await db
      .prepare('UPDATE members SET token_hash = ? WHERE id = ? AND token_hash = ?')
      .bind(await hashToken(newToken()), c.get('member').id, hash)
      .run()
  }
  return c.json({ ok: true })
})

export default account
