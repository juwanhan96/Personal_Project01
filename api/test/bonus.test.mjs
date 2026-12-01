// 보너스 카드(카드 규칙 11) 테스트. 먼저 `npm run dev:api`(DEV_TOOLS=1)를 켠다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787'
const H = 60 * 60 * 1000
const T0 = Date.parse('2030-03-10T10:00:00+09:00')
const RESET_DAY2 = Date.parse('2030-03-11T04:00:00+09:00')

async function call(method, path, { token, body, now } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(now ? { 'X-Debug-Now': String(now) } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, data: await res.json() }
}
const space = async (relation = 'couple') => (await call('POST', '/api/dev/test-space', { body: { relation }, now: T0 })).data.tokens
const current = (token, now) => call('GET', '/api/cards/current', { token, now })
const view = (token, id, now) => call('GET', `/api/cards/${id}`, { token, now })
const next = (token, fromCardId, now, extra = {}) => call('POST', '/api/cards/next', { token, body: { fromCardId, ...extra }, now })
const level = async (token, now) => (await call('GET', '/api/spaces/me', { token, now })).data.space.currentLevel
const answerBody = (card) => (card.question.type === 'choice' ? { choiceId: card.question.choices[0].id } : { text: '답' })
async function answer(token, card, now) {
  const r = await call('POST', `/api/cards/${card.id}/answers`, { token, body: answerBody(card), now })
  assert.equal(r.status, 201, JSON.stringify(r.data))
}
// 오늘 정규 카드 3장을 모두 둘 다 답한 상태로 만든다
async function finishToday(t, now) {
  let card = (await current(t.me, now)).data.card
  for (let i = 1; i <= 3; i++) {
    await answer(t.me, card, now)
    await answer(t.partner, card, now)
    if (i < 3) card = (await next(t.me, card.id, (now += 1000))).data.card
  }
  return { card, now }
}

test('오늘 카드를 다 쓰면 두 사람 모두 보너스 2장까지, 같은 카드, 하루 N장에 안 셈', async () => {
  const t = await space()
  let { card, now } = await finishToday(t, T0)
  for (const token of [t.me, t.partner]) {
    assert.deepEqual((await view(token, card.id, now)).data.follow, { state: 'done_today', bonusLeft: 2 })
  }
  // 보너스는 오늘 카드를 다 쓰기 전에는 안 된다(다른 공간)
  const other = await space()
  const c1 = (await current(other.me, T0)).data.card
  await answer(other.me, c1, T0)
  await answer(other.partner, c1, T0)
  assert.equal((await next(other.me, c1.id, T0 + 1000, { bonus: true })).data.error, 'NOT_DONE_TODAY')

  const b1 = await next(t.partner, card.id, (now += 1000), { bonus: true })
  assert.equal(b1.status, 201)
  assert.equal(b1.data.card.bonus, true)
  assert.equal(b1.data.card.kind, 'service')
  assert.equal(b1.data.card.closesAt, RESET_DAY2, '마감은 다음 날 새벽 4시')
  assert.equal(b1.data.day.count, 3, '하루 N장에 세지 않음')
  // 상대 화면: 같은 카드가 열렸다
  assert.deepEqual((await view(t.me, card.id, now)).data.follow.state, 'opened')
  // 늦게 눌러도 같은 카드
  assert.equal((await next(t.me, card.id, now + 10, { bonus: true })).data.card.id, b1.data.card.id)
  // 보너스 카드는 깊이를 고르지 않는다
  await answer(t.me, b1.data.card, now)
  await answer(t.partner, b1.data.card, now)
  assert.equal((await call('POST', `/api/cards/${b1.data.card.id}/depth`, { token: t.me, body: { choice: 'deeper' }, now })).data.error, 'BONUS_NO_DEPTH')
  assert.deepEqual((await view(t.me, b1.data.card.id, now)).data.follow, { state: 'done_today', bonusLeft: 1 })
  // 두 번째 보너스 → 그다음은 없음
  const b2 = (await next(t.me, b1.data.card.id, (now += 1000), { bonus: true })).data.card
  await answer(t.me, b2, now)
  await answer(t.partner, b2, now)
  assert.deepEqual((await view(t.me, b2.id, now)).data.follow, { state: 'done_today', bonusLeft: 0 })
  assert.equal((await next(t.me, b2.id, now + 1000, { bonus: true })).data.error, 'BONUS_LIMIT')
})

test('두 사람이 동시에 보너스를 눌러도 한 장', async () => {
  const t = await space()
  const { card, now } = await finishToday(t, T0)
  const [a, b] = await Promise.all([
    next(t.me, card.id, now + 1000, { bonus: true }),
    next(t.partner, card.id, now + 1000, { bonus: true }),
  ])
  assert.equal(a.data.card.id, b.data.card.id)
  const bonusLeft = (await view(t.me, a.data.card.id, now + 2000)).data
  assert.equal(bonusLeft.card.bonus, true)
})

test('보너스는 지금 단계 그대로, 답하지 않아도 다음 카드가 가벼워지지 않고 새벽 4시에 조용히 사라짐', async () => {
  const t = await space()
  await call('POST', '/api/dev/level', { token: t.me, body: { level: 3 }, now: T0 })
  const { card, now } = await finishToday(t, T0)
  const before = await level(t.me, now)
  // 보너스 여러 공간에서 단계 확인(섞기는 적용되므로 3 이하)
  const b = (await next(t.me, card.id, now + 1000, { bonus: true })).data.card
  assert.ok(b.level <= 3)
  assert.equal(await level(t.me, now + 1000), before, '보너스는 공간의 단계를 바꾸지 않음')
  // 한 사람만 답하고 그대로 둔다
  await answer(t.me, b, now + 2000)
  // 다음 날 새벽 4시 이후: 새 카드, 단계는 그대로(미응답 불이익 없음), 지난 카드 목록에도 없음
  const morning = (await current(t.me, RESET_DAY2 + H)).data
  assert.notEqual(morning.card.id, b.id)
  assert.equal(await level(t.me, RESET_DAY2 + H), before, '미응답 보너스는 한 단계 가볍게를 적용하지 않음')
  assert.ok(!morning.pending.some((p) => p.id === b.id), '지난 카드 목록에 나오지 않음')
})
