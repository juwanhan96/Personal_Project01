import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { KEY_LEN, REJOIN_LEN, hashToken, newInviteCode, newKeyCode, newRejoinCode, newToken, requireMember } from '../lib/auth.js'
import { blockedUntil, recordFail } from '../lib/limit.js'
import { accountView } from './account.js'
import { getNow } from '../lib/time.js'
import { startPausedCards, withDailyLimit } from '../lib/cards.js'
import { START_LEVEL, dayKey, dayStart, nextReset } from '../lib/schedule.js'
import { storyCount } from '../lib/records.js'
import { LIMIT_MESSAGE, SPACE_LIMIT, canLink, deviceUsage, membersForTokens, readTokens } from '../lib/device.js'

const RELATIONS = ['couple', 'married', 'parent_child']
const FAITH = ['both', 'one_side', 'none']
const NICKNAME_MAX = 12
const NOTICE_WINDOW = 3 * 24 * 60 * 60 * 1000 // 상대의 변경 알림은 3일 동안 보여 준다
const REJOIN_MS = 7 * 24 * 60 * 60 * 1000 // 다시 초대 코드의 만료(화면에는 보이지 않는 넉넉한 기한)

const spaces = new Hono()

function cleanNickname(v) {
  return typeof v === 'string' ? v.trim().slice(0, NICKNAME_MAX) : ''
}

// viewerId 입장에서 본 공간. 결혼 준비 중 요청은 '내가 보냄 / 상대가 보냄'으로 바꿔 보낸다.
export function spaceView(space, viewerId) {
  const requested = space.wedding_requested_by
  return {
    id: space.id,
    relation: space.relation,
    inviteCode: space.invite_code,
    options: {
      faith: space.faith,
      diffChurch: space.diff_church === 1,
      kids: space.kids === 1,
      wedding: space.wedding === 1,
      weddingRequest: requested ? (requested === viewerId ? 'me' : 'partner') : null,
    },
    dailyLimit: space.daily_limit,
    dailyLimitNext: space.daily_limit_next ?? null, // 내일부터 적용될 값
    currentLevel: space.current_level,
  }
}

// 공간을 만들 때 고른 옵션. 관계에 맞지 않는 옵션은 무시한다.
function parseCreateOptions(relation, raw = {}) {
  const faith = FAITH.includes(raw.faith) ? raw.faith : 'none' // 기본값: 신앙 질문 빼기
  return {
    faith,
    diffChurch: faith === 'both' && raw.diffChurch === true ? 1 : 0,
    kids: relation === 'married' && raw.kids === true ? 1 : 0,
    // 결혼 준비 중은 혼자 켤 수 없다: 만든 사람의 "함께 켤까요?" 요청으로만 남긴다
    weddingRequest: relation === 'couple' && raw.wedding === true,
  }
}

async function addEvent(db, spaceId, actorId, type, payload, now) {
  await eventStatement(db, spaceId, actorId, type, payload, now).run()
}

async function addMember(db, spaceId, nickname, now) {
  const token = newToken()
  const member = { id: crypto.randomUUID(), space_id: spaceId, nickname }
  await db
    .prepare('INSERT INTO members (id, space_id, nickname, token_hash, joined_at) VALUES (?, ?, ?, ?, ?)')
    .bind(member.id, spaceId, nickname, await hashToken(token), now)
    .run()
  return { token, member }
}

// 공간 만들기: 닉네임 + 관계 유형 + 옵션. 응답의 token을 기기에 저장해 이후 요청 헤더에 넣는다.
export async function createSpace(c, { nickname, relation, options }) {
  const db = c.env.DB
  const now = getNow(c)
  const opt = parseCreateOptions(relation, options)
  // 초대 코드가 겹치면 다시 뽑는다
  for (let i = 0; i < 5; i++) {
    const spaceId = crypto.randomUUID()
    try {
      await db
        .prepare(
          `INSERT INTO spaces (id, relation, invite_code, faith, diff_church, kids, current_level, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        // 관계의 시작 단계에서 출발한다(부부는 2단계)
        .bind(spaceId, relation, newInviteCode(), opt.faith, opt.diffChurch, opt.kids, START_LEVEL[relation], now)
        .run()
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) continue
      throw e
    }
    const { token, member } = await addMember(db, spaceId, nickname, now)
    if (opt.weddingRequest) {
      await db.prepare('UPDATE spaces SET wedding_requested_by = ? WHERE id = ?').bind(member.id, spaceId).run()
    }
    const row = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(spaceId).first()
    return { token, member: { id: member.id, nickname }, space: spaceView(row, member.id) }
  }
  throw new Error('초대 코드를 만들지 못했어요')
}

export async function joinSpace(c, { inviteCode, nickname }) {
  const db = c.env.DB
  const now = getNow(c)
  const space = await db.prepare('SELECT * FROM spaces WHERE invite_code = ?').bind(inviteCode).first()
  if (!space) return { error: [404, 'INVITE_NOT_FOUND', '초대 코드를 다시 확인해 주세요.'] }
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE space_id = ?').bind(space.id).first()
  if (n >= 2) return { error: [409, 'SPACE_FULL', '이미 두 사람이 함께하고 있는 공간이에요.'] }
  const { token, member } = await addMember(db, space.id, nickname, now)
  await addEvent(db, space.id, member.id, 'partner_joined', null, now)
  // 상대가 들어온 순간을 첫 카드의 도착 시각으로: 멈춰 있던 24시간이 지금부터 시작된다
  await startPausedCards(db, space.id, now)
  return { token, member: { id: member.id, nickname }, space: spaceView(space, member.id) }
}

// 여러 사이: 이 기기(가 보낸 토큰들)와 로그인한 계정의 사이를 센다. extraIds는 이번에 더해질 사람
async function deviceCheck(c, raw, extraIds = []) {
  const members = await membersForTokens(c.env.DB, readTokens(raw))
  return { members, ...(await deviceUsage(c.env.DB, members, extraIds)) }
}

// 기기가 로그인한 계정이 있으면 새로 만든·들어간 사이도 그 계정에 묶는다(상대가 같은 계정이면 묶지 않음)
async function autoLink(db, memberId, spaceId, userId) {
  if (!userId) return
  if ((await canLink(db, { id: memberId, space_id: spaceId, user_id: null }, userId)) !== 'ok') return
  await db.prepare('UPDATE members SET user_id = ? WHERE id = ? AND user_id IS NULL').bind(userId, memberId).run()
}

spaces.post('/', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  if (!RELATIONS.includes(body.relation)) return fail(c, 400, 'INVALID_RELATION', '관계를 골라 주세요.')
  // 부모와 자녀 질문은 성인 자녀 기준이라, 만드는 사람에게 '자녀가 만 19세 이상' 확인을 받는다
  if (body.relation === 'parent_child' && body.options?.adultChild !== true) {
    return fail(c, 400, 'ADULT_CHILD_REQUIRED', '자녀가 만 19세 이상인지 확인해 주세요.')
  }
  const device = await deviceCheck(c, body.deviceTokens)
  if (device.count + 1 > SPACE_LIMIT) return fail(c, 409, 'SPACE_LIMIT', LIMIT_MESSAGE)
  const result = await createSpace(c, { nickname, relation: body.relation, options: body.options })
  await autoLink(c.env.DB, result.member.id, result.space.id, device.userId)
  return c.json(result, 201)
})

spaces.post('/join', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  if (!/^[A-Z0-9]{6}$/.test(inviteCode)) return fail(c, 400, 'INVALID_INVITE', '초대 코드는 6자리예요.')
  const device = await deviceCheck(c, body.deviceTokens)
  const target = await c.env.DB.prepare('SELECT id FROM spaces WHERE invite_code = ?').bind(inviteCode).first()
  // 이 기기가 이미 그 사이의 한 자리를 쓰고 있으면 상대 자리로 또 들어가지 않는다
  if (target && device.members.some((m) => m?.space_id === target.id)) {
    return fail(c, 409, 'ALREADY_IN_SPACE', '이 기기에서 이미 함께하고 있는 사이예요. 상대의 기기에서 초대 코드를 넣어 주세요.')
  }
  if (device.count + 1 > SPACE_LIMIT) return fail(c, 409, 'SPACE_LIMIT', LIMIT_MESSAGE)
  const result = await joinSpace(c, { inviteCode, nickname })
  if (result.error) return fail(c, ...result.error)
  await autoLink(c.env.DB, result.member.id, result.space.id, device.userId)
  return c.json(result, 201)
})

// 우편함: 이 기기가 가진 토큰들의 사이 목록. 토큰마다 따로 확인하고, 기기 주인에게만 돌려준다.
// 상태에는 답 내용을 넣지 않는다.
// 내 차례: new_card 새 카드(아직 둘 다 안 답함) / partner_answered 상대가 먼저 답함 / answers_ready 둘 다 답해 열어볼 수 있음
// 상대 차례: waiting_answer 나는 답했고 상대를 기다림 / waiting_partner 상대가 들어오기 전
// 그 밖: can_open 다음 카드를 열 수 있음 / quiet 오늘 카드를 다 씀(내일 새벽 4시)
spaces.post('/list', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const body = await readJson(c)
  const members = await membersForTokens(db, readTokens(body.tokens))
  const items = await Promise.all(members.map(async (m, i) => (m ? { i, ...(await mailboxItem(db, m, now)) } : { i, gone: true })))
  return c.json({ items })
})

async function mailboxItem(db, member, now) {
  const [space, partner, latest, activity, today] = await Promise.all([
    db.prepare('SELECT id, relation, created_at, daily_limit, daily_limit_next, daily_limit_next_from FROM spaces WHERE id = ?').bind(member.space_id).first(),
    db.prepare('SELECT nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
    db
      .prepare(
        `SELECT c.closes_at, c.both_answered_at,
                (SELECT 1 FROM answers a WHERE a.card_id = c.id AND a.member_id = ?) AS mine,
                (SELECT opened_at FROM answers a WHERE a.card_id = c.id AND a.member_id = ?) AS opened,
                (SELECT 1 FROM answers a WHERE a.card_id = c.id AND a.member_id <> ?) AS theirs
         FROM cards c WHERE c.space_id = ? AND c.arrived_at <= ? AND c.is_bonus = 0
         ORDER BY c.arrived_at DESC LIMIT 1`,
      )
      .bind(member.id, member.id, member.id, member.space_id, now)
      .first(),
    db
      .prepare(
        `SELECT MAX(t) AS at FROM (
           SELECT MAX(arrived_at) AS t FROM cards WHERE space_id = ? AND arrived_at <= ?
           UNION ALL SELECT MAX(a.submitted_at) FROM answers a JOIN cards c ON c.id = a.card_id WHERE c.space_id = ? AND a.submitted_at <= ?
           UNION ALL SELECT MAX(joined_at) FROM members WHERE space_id = ?)`,
      )
      .bind(member.space_id, now, member.space_id, now, member.space_id)
      .first(),
    db.prepare('SELECT COUNT(*) AS n FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at <= ?').bind(member.space_id, dayStart(now), now).first(),
  ])
  let status = 'quiet'
  if (!partner) status = 'waiting_partner'
  else if (latest?.both_answered_at && !latest.opened) status = 'answers_ready'
  else if (latest && !latest.both_answered_at && now < latest.closes_at) {
    // 내가 아직 안 답함: 상대가 먼저 답했으면 '답장 도착', 아니면 '새 카드'
    status = latest.mine ? 'waiting_answer' : latest.theirs ? 'partner_answered' : 'new_card'
  } else if (today.n === 0) status = 'new_card' // 새 날의 첫 카드가 열기를 기다림(첫 카드는 들어가면 도착)
  else if (today.n < withDailyLimit(space, now).daily_limit) status = 'can_open' // 오늘 카드가 더 남음
  return {
    spaceId: space.id,
    relation: space.relation,
    myNickname: member.nickname,
    alias: member.alias ?? null, // 내가 붙인 별칭(기기 주인에게만)
    partnerName: partner?.nickname ?? null,
    status,
    hasNews: ['new_card', 'partner_answered', 'answers_ready'].includes(status), // 내 차례
    lastActivityAt: Math.max(activity?.at ?? 0, space.created_at),
    linked: Boolean(member.user_id), // 이 사이의 내 자리가 계정에 묶였는지(기기 주인에게만)
    storyCount: await storyCount(db, member.space_id), // 우편함의 작은 엽서 진행 막대(기기 주인에게만)
  }
}

async function meView(c, member) {
  const db = c.env.DB
  const now = getNow(c)
  const [rawSpace, partner, events, account] = await Promise.all([
    db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first(),
    db.prepare('SELECT id, nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
    // 상대가 한 일만 알림으로 보낸다(내가 한 일은 이미 안다)
    db
      .prepare(
        `SELECT id, type, payload, created_at FROM space_events
         WHERE space_id = ? AND actor_id IS NOT NULL AND actor_id <> ? AND created_at > ?
         ORDER BY created_at DESC LIMIT 10`,
      )
      .bind(member.space_id, member.id, now - NOTICE_WINDOW)
      .all(),
    accountView(db, member),
  ])
  // 상대 자리의 다시 초대 코드: 만든 쪽(상대가 아닌 사람)에게만, 지금 유효한 것 하나
  const rejoin = partner
    ? await db.prepare('SELECT code, created_at FROM rejoin_codes WHERE member_id = ? AND expires_at > ?').bind(partner.id, now).first()
    : null
  const space = withDailyLimit(rawSpace, now)
  return {
    // alias: 내가 이 사이에 붙인 별칭(나에게만). 상대의 별칭은 절대 보내지 않는다
    member: { id: member.id, nickname: member.nickname, alias: member.alias ?? null },
    partner: partner ? { nickname: partner.nickname } : null,
    space: spaceView(space, member.id),
    storyCount: await storyCount(db, member.space_id), // 우리가 나눈 이야기 N개
    account, // 소셜 계정 연결 상태(머리글 [로그인]·옵션의 계정 칸)
    rejoin: rejoin ? { code: rejoin.code, createdAt: rejoin.created_at } : null,
    notices: events.results.map((e) => ({
      id: e.id,
      type: e.type,
      payload: e.payload ? JSON.parse(e.payload) : null,
      createdAt: e.created_at,
    })),
  }
}

spaces.get('/me', requireMember, async (c) => c.json(await meView(c, c.get('member'))))

// 이 사이에서의 나: 별칭(나만 보는 사이 이름) · 닉네임(상대에게 보이는 이름)
// - alias: 12자까지, 빈 값이면 지움(기본 "상대 닉네임 · 관계"). 상대에게 알리지 않는다.
// - nickname: 1~12자. 바꾸면 상대에게 알림(상대 화면에도 다음 확인 때 반영)
spaces.patch('/me', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const body = await readJson(c)
  const statements = []
  if ('alias' in body) {
    if (body.alias !== null && typeof body.alias !== 'string') return fail(c, 400, 'INVALID_ALIAS', '별칭을 다시 적어 주세요.')
    const alias = (body.alias ?? '').trim()
    if (alias.length > NICKNAME_MAX) return fail(c, 400, 'INVALID_ALIAS', `별칭은 ${NICKNAME_MAX}자까지예요.`)
    statements.push(db.prepare('UPDATE members SET alias = ? WHERE id = ?').bind(alias || null, member.id))
    member.alias = alias || null
  }
  if ('nickname' in body) {
    const nickname = cleanNickname(body.nickname)
    if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
    if (nickname !== member.nickname) {
      statements.push(
        db.prepare('UPDATE members SET nickname = ? WHERE id = ?').bind(nickname, member.id),
        eventStatement(db, member.space_id, member.id, 'nickname_changed', { from: member.nickname, to: nickname }, now),
      )
      member.nickname = nickname
    }
  }
  if (statements.length > 0) await db.batch(statements)
  return c.json(await meView(c, member))
})

// 초대 링크 미리보기: "○○님의 초대예요. 새 사이로 들어갈까요?"
// 초대 코드를 가진 사람에게 만든 사람의 닉네임과 관계만 보여 준다(공간 id는 보내지 않는다).
// 이 기기가 이미 그 사이에 있으면 held(기기 토큰 목록의 순번)로 알려 그 사이로 보낸다.
spaces.post('/invite-preview', async (c) => {
  const db = c.env.DB
  const body = await readJson(c)
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''
  if (!/^[A-Z0-9]{6}$/.test(inviteCode)) return fail(c, 400, 'INVALID_INVITE', '초대 코드는 6자리예요.')
  const space = await db.prepare('SELECT id, relation FROM spaces WHERE invite_code = ?').bind(inviteCode).first()
  if (!space) return fail(c, 404, 'INVITE_NOT_FOUND', '초대 코드를 다시 확인해 주세요.')
  const device = await deviceCheck(c, body.deviceTokens)
  const held = device.members.findIndex((m) => m?.space_id === space.id)
  const { results } = await db.prepare('SELECT nickname FROM members WHERE space_id = ? ORDER BY joined_at').bind(space.id).all()
  return c.json({
    inviterName: results[0]?.nickname ?? null,
    relation: space.relation,
    held: held >= 0 ? held : null,
    full: held < 0 && results.length >= 2,
    limitReached: held < 0 && device.count + 1 > SPACE_LIMIT,
  })
})

// ───────────── 쓰던 공간으로 돌아가기 ─────────────

// [다시 초대하기]: 상대 자리 전용 코드를 새로 만든다(A든 B든). 예전 코드는 바로 무효가 된다.
spaces.post('/rejoin-code', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const partner = await db.prepare('SELECT id FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first()
  if (!partner) return fail(c, 409, 'NO_PARTNER', '아직 상대가 들어오지 않았어요. 처음 초대 코드를 보내 주세요.')
  for (let i = 0; i < 5; i++) {
    try {
      await db
        .prepare(
          `INSERT INTO rejoin_codes (member_id, code, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(member_id) DO UPDATE SET code = excluded.code, created_by = excluded.created_by,
             created_at = excluded.created_at, expires_at = excluded.expires_at`,
        )
        .bind(partner.id, newRejoinCode(), member.id, now, now + REJOIN_MS)
        .run()
      return c.json(await meView(c, member))
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e // 다른 공간의 코드와 겹치면 다시 뽑는다
    }
  }
  throw new Error('다시 초대 코드를 만들지 못했어요')
})

// 내 열쇠 코드(예비). 본인에게만 보인다. 처음 볼 때 만든다.
spaces.get('/key-code', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  for (let i = 0; i < 5; i++) {
    const row = await db.prepare('SELECT key_code FROM members WHERE id = ?').bind(member.id).first()
    if (row?.key_code) return c.json({ keyCode: row.key_code })
    try {
      await db.prepare('UPDATE members SET key_code = ? WHERE id = ? AND key_code IS NULL').bind(newKeyCode(), member.id).run()
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e
    }
  }
  throw new Error('열쇠 코드를 만들지 못했어요')
})

// 시작 화면 "쓰던 공간으로 돌아가기": 다시 초대 코드(8자리) 또는 열쇠 코드(12자리)로 들어온다.
// - 다시 초대 코드: 한 번 쓰면 끝. 그 자리의 예전 기기 접속은 모두 끊는다.
// - 열쇠 코드: 이 기기용 토큰을 하나 더 발급한다(로그인으로 다른 기기에서 불러오기와 같은 방식).
// 잘못된 코드를 계속 넣으면 잠시 막는다.
spaces.post('/return', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const until = await blockedUntil(c, now)
  if (until) {
    const min = Math.max(1, Math.ceil((until - now) / 60000))
    return fail(c, 429, 'TOO_MANY_TRIES', `잘못된 코드를 여러 번 넣었어요. ${min}분 뒤에 다시 시도해 주세요.`)
  }
  const body = await readJson(c)
  const raw = body.code
  const code = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''
  let target = null
  if (code.length === REJOIN_LEN) {
    const row = await db.prepare('SELECT member_id FROM rejoin_codes WHERE code = ? AND expires_at > ?').bind(code, now).first()
    if (row) target = { id: row.member_id, kind: 'rejoin' }
  } else if (code.length === KEY_LEN) {
    const row = await db.prepare('SELECT id FROM members WHERE key_code = ?').bind(code).first()
    if (row) target = { id: row.id, kind: 'key' }
  }
  if (!target) {
    await recordFail(c, now)
    if (code.length === 6) {
      return fail(c, 400, 'FIRST_INVITE_CODE', "처음 초대 코드로는 돌아갈 수 없어요. 상대에게 '다시 초대하기'를 부탁해 주세요.")
    }
    return fail(c, 404, 'CODE_NOT_FOUND', '코드를 다시 확인해 주세요. 다시 초대 코드는 한 번만 쓸 수 있어요.')
  }
  // 여러 사이: 돌아갈 사이까지 더해 5개를 넘으면 막는다(코드는 쓰지 않은 채로 둔다)
  const device = await deviceCheck(c, body.deviceTokens, [target.id])
  if (device.count > SPACE_LIMIT) return fail(c, 409, 'SPACE_LIMIT', LIMIT_MESSAGE)
  if (target.kind === 'rejoin') {
    // 지우면서 확인해 동시에 두 번 써도 한 번만 통과한다
    const used = await db.prepare('DELETE FROM rejoin_codes WHERE code = ? AND expires_at > ? RETURNING member_id').bind(code, now).first()
    if (!used) return fail(c, 404, 'CODE_NOT_FOUND', '코드를 다시 확인해 주세요. 다시 초대 코드는 한 번만 쓸 수 있어요.')
  }

  const token = newToken()
  const hash = await hashToken(token)
  const member = await db.prepare('SELECT id, space_id, nickname FROM members WHERE id = ?').bind(target.id).first()
  if (target.kind === 'rejoin') {
    await db.batch([
      db.prepare('UPDATE members SET token_hash = ? WHERE id = ?').bind(hash, member.id),
      db.prepare('DELETE FROM member_tokens WHERE member_id = ?').bind(member.id),
      eventStatement(db, member.space_id, member.id, 'partner_rejoined', null, now),
    ])
  } else {
    await db.prepare('INSERT INTO member_tokens (token_hash, member_id, created_at) VALUES (?, ?, ?)').bind(hash, member.id, now).run()
  }
  const space = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first()
  return c.json({ token, via: target.kind, member: { id: member.id, nickname: member.nickname }, space: spaceView(space, member.id) })
})

// 질문 방향 옵션 바꾸기. 두 사람 누구나 바꿀 수 있고, 바뀐 내용은 상대에게 알림으로 보인다.
// 다음 카드부터 적용된다(카드를 뽑을 때 그 시점의 옵션을 쓰므로 따로 할 일이 없다).
// 예외 · 결혼 준비 중: 켜기는 두 사람 모두 동의해야 하고, 끄기는 한 사람만 해도 바로 꺼진다.
spaces.patch('/options', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const body = await readJson(c)
  const space = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first()

  const updates = [] // [칸, 값, 알림에 쓸 이름]
  if ('faith' in body) {
    if (!FAITH.includes(body.faith)) return fail(c, 400, 'INVALID_OPTION', '신앙 질문 옵션을 다시 골라 주세요.')
    if (body.faith !== space.faith) updates.push(['faith', body.faith, 'faith'])
  }
  if ('diffChurch' in body) {
    if (typeof body.diffChurch !== 'boolean') return fail(c, 400, 'INVALID_OPTION', '같은 교회 옵션을 다시 골라 주세요.')
    if (Number(body.diffChurch) !== space.diff_church) updates.push(['diff_church', Number(body.diffChurch), 'diffChurch'])
  }
  if ('kids' in body) {
    if (space.relation !== 'married' || typeof body.kids !== 'boolean') {
      return fail(c, 400, 'INVALID_OPTION', '자녀 옵션은 부부 공간에서만 쓸 수 있어요.')
    }
    if (Number(body.kids) !== space.kids) updates.push(['kids', Number(body.kids), 'kids'])
  }
  // 하루 카드 수: 다음 날(새벽 4시)부터 적용. 지금 값과 같게 고르면 예약을 취소한다
  let dailyLimitStatement = null
  if ('dailyLimit' in body) {
    const n = body.dailyLimit
    if (!Number.isInteger(n) || n < 1 || n > 5) return fail(c, 400, 'INVALID_OPTION', '하루 카드는 1~5장 사이로 골라 주세요.')
    // 지금 시각에 적용 중인 값(예약이 이미 시작됐으면 그 값)을 확정해 두고 새 예약을 건다
    const current = withDailyLimit(space, now)
    if (n === current.daily_limit) {
      if (current.daily_limit_next || current.daily_limit !== space.daily_limit) {
        dailyLimitStatement = db
          .prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = NULL, daily_limit_next_from = NULL WHERE id = ?')
          .bind(current.daily_limit, space.id)
      }
    } else if (n !== current.daily_limit_next) {
      dailyLimitStatement = db
        .prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = ?, daily_limit_next_from = ? WHERE id = ?')
        .bind(current.daily_limit, n, dayKey(nextReset(now)), space.id)
    }
  }

  if ('wedding' in body && (space.relation !== 'couple' || typeof body.wedding !== 'boolean')) {
    return fail(c, 400, 'INVALID_OPTION', '결혼 준비 중 옵션은 커플 공간에서만 쓸 수 있어요.')
  }

  const statements = []
  if (dailyLimitStatement) {
    statements.push(dailyLimitStatement, eventStatement(db, space.id, member.id, 'option_changed', { option: 'dailyLimit', value: body.dailyLimit }, now))
  }
  for (const [column, value, name] of updates) {
    statements.push(db.prepare(`UPDATE spaces SET ${column} = ? WHERE id = ?`).bind(value, space.id))
    statements.push(eventStatement(db, space.id, member.id, 'option_changed', { option: name, value }, now))
  }

  if (body.wedding === true && space.wedding === 0) {
    if (space.wedding_requested_by && space.wedding_requested_by !== member.id) {
      // 상대가 먼저 요청했고 내가 동의 → 켜짐
      statements.push(
        db
          .prepare('UPDATE spaces SET wedding = 1, wedding_on_at = ?, wedding_requested_by = NULL WHERE id = ?')
          .bind(now, space.id),
        eventStatement(db, space.id, member.id, 'wedding_on', null, now),
      )
    } else if (!space.wedding_requested_by) {
      // 내가 먼저 요청 → 상대에게 "함께 켤까요?"
      statements.push(
        db.prepare('UPDATE spaces SET wedding_requested_by = ? WHERE id = ?').bind(member.id, space.id),
        eventStatement(db, space.id, member.id, 'wedding_requested', null, now),
      )
    }
  } else if (body.wedding === false) {
    if (space.wedding === 1) {
      // 끄기는 한 사람만 해도 바로
      statements.push(
        db.prepare('UPDATE spaces SET wedding = 0, wedding_on_at = NULL WHERE id = ?').bind(space.id),
        eventStatement(db, space.id, member.id, 'wedding_off', null, now),
      )
    } else if (space.wedding_requested_by) {
      // 보낸 요청 거두기, 또는 받은 요청을 지금은 넘기기.
      // 넘긴 사실은 상대에게 알리지 않는다(거절처럼 느껴지는 부담을 만들지 않기 위해). 요청만 조용히 사라진다.
      statements.push(db.prepare('UPDATE spaces SET wedding_requested_by = NULL WHERE id = ?').bind(space.id))
    }
  }

  if (statements.length > 0) await db.batch(statements)
  return c.json(await meView(c, member))
})

function eventStatement(db, spaceId, actorId, type, payload, now) {
  return db
    .prepare('INSERT INTO space_events (id, space_id, actor_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), spaceId, actorId, type, payload ? JSON.stringify(payload) : null, now)
}

export default spaces
