// 쓰던 공간으로 돌아가기: 다시 초대 코드 · 열쇠 코드 · 이 기기에서 나가기 · 잘못된 코드 막기
// 로컬 API(8787, DEV_TOOLS=1)가 켜져 있어야 한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://localhost:8787'
const DAY = 24 * 60 * 60 * 1000

async function call(method, path, { token, body, now, ip } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(now ? { 'X-Debug-Now': String(now) } : {}),
      // 테스트마다 '접속한 곳'을 나눠 잘못된 코드 막기가 서로 겹치지 않게
      'X-Debug-IP': ip ?? `t-${Math.random()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, data: await res.json().catch(() => null) }
}
const space = async () => (await call('POST', '/api/dev/test-space', { body: { relation: 'couple' } })).data.tokens
const me = (token) => call('GET', '/api/spaces/me', { token })

test('다시 초대하기: 상대 자리 전용, 새로 만들면 예전 코드 무효, 한 번 쓰면 끝, 예전 기기는 끊김', async () => {
  const t = await space()
  const before = (await me(t.partner)).data
  // A가 B 자리의 코드를 만든다. A에게만 보이고 B에게는 안 보인다
  const a1 = (await call('POST', '/api/spaces/rejoin-code', { token: t.me })).data
  const code1 = a1.rejoin.code
  assert.match(code1, /^[A-Z0-9]{8}$/)
  assert.equal((await me(t.partner)).data.rejoin, null, '대상 자리의 사람에게는 보이지 않음')
  // 새로 만들기 → 예전 코드는 바로 무효, 화면에는 지금 코드 하나
  const code2 = (await call('POST', '/api/spaces/rejoin-code', { token: t.me })).data.rejoin.code
  assert.notEqual(code2, code1)
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: code1 } })).data.error, 'CODE_NOT_FOUND')
  // 들어오기(소문자·공백·하이픈 섞어도 됨)
  const pretty = `${code2.slice(0, 4).toLowerCase()}-${code2.slice(4)} `
  const r = await call('POST', '/api/spaces/return', { body: { code: pretty } })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  assert.equal(r.data.via, 'rejoin')
  const after = (await me(r.data.token)).data
  assert.equal(after.member.id, before.member.id, '같은 자리(닉네임·기록 그대로)')
  assert.equal(after.member.nickname, before.member.nickname)
  assert.equal((await me(t.partner)).status, 401, '예전 기기는 끊김')
  assert.equal((await me(t.me)).status, 200, '상대는 그대로')
  assert.equal((await me(t.me)).data.rejoin, null, '쓴 코드는 화면에서도 사라짐')
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: code2 } })).data.error, 'CODE_NOT_FOUND', '한 번만')
  // 상대에게 알림
  assert.ok((await me(t.me)).data.notices.some((n) => n.type === 'partner_rejoined'))
  // B도 A 자리의 코드를 만들 수 있다
  assert.match((await call('POST', '/api/spaces/rejoin-code', { token: r.data.token })).data.rejoin.code, /^[A-Z0-9]{8}$/)
})

test('다시 초대 코드: 상대가 없으면 못 만듦, 7일 뒤 만료, 처음 초대 코드로는 못 돌아감', async () => {
  const alone = (await call('POST', '/api/spaces', { body: { nickname: '혼자', relation: 'couple' } })).data
  assert.equal((await call('POST', '/api/spaces/rejoin-code', { token: alone.token })).data.error, 'NO_PARTNER')
  assert.equal(
    (await call('POST', '/api/spaces/return', { body: { code: alone.space.inviteCode } })).data.error,
    'FIRST_INVITE_CODE',
  )
  const t = await space()
  const T = Date.now()
  const code = (await call('POST', '/api/spaces/rejoin-code', { token: t.me, now: T })).data.rejoin.code
  assert.equal((await call('GET', '/api/spaces/me', { token: t.me, now: T + 7 * DAY + 1 })).data.rejoin, null)
  assert.equal((await call('POST', '/api/spaces/return', { body: { code }, now: T + 7 * DAY + 1 })).data.error, 'CODE_NOT_FOUND')
})

test('열쇠 코드: 본인에게만, 바뀌지 않음, 들어오면 이 기기용 토큰을 하나 더(다른 기기는 그대로)', async () => {
  const t = await space()
  const k = (await call('GET', '/api/spaces/key-code', { token: t.me })).data.keyCode
  assert.match(k, /^[A-Z0-9]{12}$/)
  assert.equal((await call('GET', '/api/spaces/key-code', { token: t.me })).data.keyCode, k, '다시 봐도 같은 코드')
  assert.notEqual((await call('GET', '/api/spaces/key-code', { token: t.partner })).data.keyCode, k, '사람마다 다름')
  assert.equal(JSON.stringify((await me(t.partner)).data).includes(k), false, '상대 응답에는 없음')
  const r = await call('POST', '/api/spaces/return', { body: { code: `${k.slice(0, 4)}-${k.slice(4, 8)}-${k.slice(8)}` } })
  assert.equal(r.data.via, 'key')
  assert.equal((await me(r.data.token)).data.member.id, (await me(t.me)).data.member.id)
  assert.equal((await me(t.me)).status, 200, '처음 기기도 그대로')
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: k } })).status, 200, '열쇠 코드는 여러 번 쓸 수 있음')
})

test('이 기기에서 나가기: 이 기기 토큰만 끊김, 열쇠 코드로 다시 들어옴', async () => {
  const t = await space()
  const k = (await call('GET', '/api/spaces/key-code', { token: t.me })).data.keyCode
  const second = (await call('POST', '/api/spaces/return', { body: { code: k } })).data.token
  assert.equal((await call('POST', '/api/account/logout', { token: t.me })).status, 200)
  assert.equal((await me(t.me)).status, 401, '나간 기기')
  assert.equal((await me(second)).status, 200, '다른 기기는 그대로')
  assert.equal((await call('POST', '/api/account/logout', { token: second })).status, 200)
  assert.equal((await me(second)).status, 401)
  assert.equal((await me(t.partner)).status, 200, '상대는 그대로')
  const back = (await call('POST', '/api/spaces/return', { body: { code: k } })).data
  assert.equal((await me(back.token)).status, 200)
})

test('잘못된 코드를 계속 넣으면 막힘(맞는 코드도), 10분 뒤 풀림', async () => {
  const t = await space()
  const k = (await call('GET', '/api/spaces/key-code', { token: t.me })).data.keyCode
  const ip = `limit-${Date.now()}`
  const T = Date.now()
  for (let i = 0; i < 5; i++) {
    assert.equal((await call('POST', '/api/spaces/return', { body: { code: 'ZZZZZZZZ' }, ip, now: T + i })).status, 404)
  }
  const blocked = await call('POST', '/api/spaces/return', { body: { code: k }, ip, now: T + 10 })
  assert.equal(blocked.status, 429)
  assert.match(blocked.data.message, /분 뒤에 다시 시도해 주세요/)
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: k }, ip: `${ip}-other`, now: T + 10 })).status, 200, '다른 곳은 영향 없음')
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: k }, ip, now: T + 10 * 60 * 1000 + 1 })).status, 200, '10분 뒤 풀림')
})
