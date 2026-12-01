// 12단계 간편 로그인 테스트.
// 시험용 값(가짜 Client ID)을 넣은 두 번째 로컬 API가 필요하다(사용자 .dev.vars와 무관):
//   npx wrangler dev --port 8788 --inspector-port 9331 --var BETTER_AUTH_URL:http://localhost:8788
//     --var WEB_URL:http://localhost:5174 --var CORS_ORIGINS:http://localhost:5174
//     --var BETTER_AUTH_SECRET:test-only-... --var KAKAO_CLIENT_ID:test-kakao-rest-key --var KAKAO_CLIENT_SECRET:x
//     --var GOOGLE_CLIENT_ID:test-google-id.apps.googleusercontent.com --var GOOGLE_CLIENT_SECRET:x
// 실제 카카오·구글 화면은 거치지 않는다: 시작 주소가 올바른지 확인하고, 로그인 '뒤'의 처리는 개발용 가짜 로그인으로 확인한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.AUTH_API_BASE ?? 'http://localhost:8788'
// 시험 서버의 WEB_URL(로그인 뒤 돌아갈 화면 주소)
const WEB = process.env.AUTH_WEB_URL ?? 'http://localhost:5174'
const DAY = 24 * 60 * 60 * 1000
const T0 = Date.parse('2030-06-10T10:00:00+09:00')

async function call(method, path, { token, body, now, redirect = 'follow' } = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(now ? { 'X-Debug-Now': String(now) } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status: res.status, data, headers: res.headers }
}
const space = async (now = T0) => (await call('POST', '/api/dev/test-space', { body: { relation: 'couple' }, now })).data.tokens
const ticket = async (token, provider = 'kakao', now) => {
  const r = await call('POST', '/api/account/ticket', { token, body: { provider }, now })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  return new URL(r.data.url).searchParams.get('h')
}
const fakeLogin = async (body, now) => (await call('POST', '/api/dev/fake-login', { body, now })).data.location
const uid = () => String(Math.floor(Math.random() * 1e12))
// 시험용 값을 넣은 두 번째 서버가 없으면 이 파일의 테스트는 건너뛴다(npm test 전체가 실패하지 않게)
const up = await fetch(BASE + '/api/account/providers')
  .then((r) => r.json())
  .then((d) => d.providers?.length > 0)
  .catch(() => false)
const opts = { skip: up ? false : `${BASE}에 시험용 로그인 서버가 없어 건너뜀` }

test('켜진 제공자와 로그인 시작 주소: 카카오는 닉네임만, 콜백은 API 주소', opts, async () => {
  assert.deepEqual((await call('GET', '/api/account/providers')).data.providers, ['kakao', 'google'])
  const t = await space()
  assert.equal((await call('POST', '/api/account/ticket', { body: { provider: 'kakao' } })).status, 401, '참여 토큰 없이는 표를 못 받음')
  assert.equal((await call('POST', '/api/account/ticket', { token: t.me, body: { provider: 'naver' } })).data.error, 'PROVIDER_OFF')

  const h = await ticket(t.me, 'kakao')
  const r = await call('GET', `/api/account/start?provider=kakao&h=${h}`, { redirect: 'manual' })
  assert.equal(r.status, 302)
  const to = new URL(r.headers.get('location'))
  assert.equal(to.origin + to.pathname, 'https://kauth.kakao.com/oauth/authorize')
  assert.equal(to.searchParams.get('client_id'), 'test-kakao-rest-key')
  assert.equal(to.searchParams.get('redirect_uri'), 'http://localhost:8788/api/auth/callback/kakao')
  assert.equal(to.searchParams.get('scope'), 'profile_nickname', '이메일·프로필 사진은 요청하지 않음')
  assert.ok((r.headers.get('set-cookie') ?? '').length > 0, 'OAuth 상태 쿠키가 API 주소에 저장됨')

  const g = await call('GET', '/api/account/start?provider=google', { redirect: 'manual' }) // 다른 기기 불러오기
  const gto = new URL(g.headers.get('location'))
  assert.equal(gto.host, 'accounts.google.com')
  assert.equal(gto.searchParams.get('redirect_uri'), 'http://localhost:8788/api/auth/callback/google')

  // 잘못된 표 → 화면으로 오류
  const bad = await call('GET', '/api/account/start?provider=kakao&h=nope', { redirect: 'manual' })
  assert.equal(bad.headers.get('location'), WEB + '/?account=error')
})

test('지금 기기를 계정에 연결 → 다른 기기에서 불러오기(새 토큰, 같은 공간), 코드는 한 번만', opts, async () => {
  const t = await space()
  const kakaoId = uid()
  assert.equal((await call('GET', '/api/account/me', { token: t.me })).data.linked, false)
  const loc = await fakeLogin({ h: await ticket(t.me), provider: 'kakao', accountId: kakaoId, name: '카카오닉' })
  assert.equal(loc, WEB + '/?account=linked')
  assert.deepEqual((await call('GET', '/api/account/me', { token: t.me })).data, { linked: true, provider: 'kakao', name: '카카오닉' })

  // 다른 기기: 같은 카카오 계정으로 로그인
  const back = new URL(await fakeLogin({ provider: 'kakao', accountId: kakaoId }))
  assert.equal(back.searchParams.get('account'), 'restore')
  const code = back.searchParams.get('code')
  const red = await call('POST', '/api/account/redeem', { body: { code } })
  assert.equal(red.status, 200)
  const meOld = (await call('GET', '/api/spaces/me', { token: t.me })).data
  assert.equal(red.data.tokens.length, 1, '이 계정에 묶인 사이 하나')
  const meNew = (await call('GET', '/api/spaces/me', { token: red.data.tokens[0].token })).data
  assert.equal(meNew.member.id, meOld.member.id, '같은 참여 정보(공간·기록 그대로)')
  assert.equal((await call('GET', '/api/spaces/me', { token: t.me })).status, 200, '처음 기기도 그대로 쓸 수 있음')
  assert.equal((await call('POST', '/api/account/redeem', { body: { code } })).data.error, 'INVALID_CODE', '코드는 한 번만')

  // 연결된 공간이 없는 계정
  assert.equal(await fakeLogin({ provider: 'google', accountId: uid() }), WEB + '/?account=none')
})

test('이미 다른 계정에 연결됨 / 상대와 같은 계정 / 표 시간 초과', opts, async () => {
  const t = await space()
  const k1 = uid()
  await fakeLogin({ h: await ticket(t.me), accountId: k1 })
  assert.equal(await fakeLogin({ h: await ticket(t.me), accountId: uid() }), WEB + '/?account=already_linked')
  assert.equal(await fakeLogin({ h: await ticket(t.partner), accountId: k1 }), WEB + '/?account=partner_account')
  // 표를 받고 11분 뒤
  const old = await ticket(t.partner, 'kakao', T0)
  assert.equal(await fakeLogin({ h: old, accountId: uid() }, T0 + 11 * 60 * 1000), WEB + '/?account=error')
})

test('[내 계정에 저장하기]: 로그인해야 저장, 저장한 카드는 30일 삭제에서 빠지고 상대 답도 함께 남음', opts, async () => {
  const t = await space(T0)
  const mk = async () => (await call('POST', '/api/dev/next-card', { token: t.me, body: { type: 'text' }, now: T0 })).data.card
  const keep = await mk()
  const drop = await mk()
  for (const card of [keep, drop]) {
    await call('POST', `/api/cards/${card.id}/answers`, { token: t.me, body: { text: `내 답 ${card.id}` }, now: T0 })
    await call('POST', `/api/cards/${card.id}/answers`, { token: t.partner, body: { text: `상대 답 ${card.id}` }, now: T0 })
    await call('POST', `/api/cards/${card.id}/open`, { token: t.me, now: T0 })
  }
  assert.equal((await call('POST', `/api/records/${keep.id}/save`, { token: t.me, now: T0 })).data.error, 'LOGIN_REQUIRED')
  await fakeLogin({ h: await ticket(t.me, 'kakao', T0), accountId: uid() }, T0)
  assert.equal((await call('POST', `/api/records/${keep.id}/save`, { token: t.me, now: T0 })).data.saved, true)
  const rec = (await call('GET', '/api/records', { token: t.me, now: T0 + 29 * DAY + 12 * 60 * 60 * 1000 })).data
  const k = rec.items.find((i) => i.id === keep.id)
  const d = rec.items.find((i) => i.id === drop.id)
  assert.deepEqual([k.saved, k.dMinus1, k.purgeAt], [true, false, null], '저장한 카드: 경고·삭제 시각 없음')
  assert.equal(d.dMinus1, true)
  assert.equal(rec.account.linked, true)
  // 31일 뒤 정리 작업
  await call('POST', '/api/dev/purge', { now: T0 + 31 * DAY })
  const after = (await call('GET', '/api/records', { token: t.me, now: T0 + 31 * DAY })).data
  const k2 = after.items.find((i) => i.id === keep.id)
  assert.deepEqual([k2.me.answer.text, k2.partner.answer.text], [`내 답 ${keep.id}`, `상대 답 ${keep.id}`], '저장한 카드는 상대 답까지 남음')
  assert.equal(after.items.find((i) => i.id === drop.id).me.answer.text, null, '저장 안 한 카드는 지워짐')
  // 상대 화면에서도 남아 있음
  const p = (await call('GET', '/api/records', { token: t.partner, now: T0 + 31 * DAY })).data.items.find((i) => i.id === keep.id)
  assert.equal(p.me.answer.text, `상대 답 ${keep.id}`)
})
