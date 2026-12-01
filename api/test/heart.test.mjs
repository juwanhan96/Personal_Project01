// 9단계 속마음 카드 테스트. 먼저 `npm run dev:api`(DEV_TOOLS=1)를 켠다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787'
const H = 60 * 60 * 1000
const T0 = Date.parse('2030-02-10T10:00:00+09:00')
const RESET_DAY2 = Date.parse('2030-02-11T04:00:00+09:00')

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
const next = (token, fromCardId, now, depth) => call('POST', '/api/cards/next', { token, body: { fromCardId, depth }, now })
const leave = (token, text, now) => call('POST', '/api/heart-notes', { token, body: { text }, now })
const level = async (token, now) => (await call('GET', '/api/spaces/me', { token, now })).data.space.currentLevel
const answerBody = (card) =>
  card.question.type === 'choice' ? { choiceId: card.question.choices[0].id } : { text: '답' }
async function finish(t, card, now) {
  for (const token of [t.me, t.partner]) {
    const r = await call('POST', `/api/cards/${card.id}/answers`, { token, body: answerBody(card), now })
    assert.equal(r.status, 201, JSON.stringify(r.data))
  }
}

test('남기기·고치기·지우기: 쓴 사람만, 열리기 전까지만, 상대에게는 열리기 전까지 보이지 않음', async () => {
  const t = await space()
  const { card } = (await current(t.me, T0)).data
  assert.equal((await leave(t.me, '   ', T0)).status, 400)
  assert.equal((await leave(t.me, 'x'.repeat(201), T0)).status, 400)
  const made = await leave(t.me, '요즘 제일 고마웠던 순간 이야기해 볼래?', T0)
  assert.equal(made.status, 201)
  const id = made.data.myNote.id
  assert.equal((await leave(t.me, '하나 더', T0)).data.error, 'NOTE_EXISTS', '한 사람당 열리지 않은 것은 하나')
  // 내 카드 화면에는 내 글, 상대 화면에는 없음
  assert.equal((await view(t.me, card.id, T0)).data.myNote.text, '요즘 제일 고마웠던 순간 이야기해 볼래?')
  const theirs = (await view(t.partner, card.id, T0)).data
  assert.equal(theirs.myNote, null)
  assert.ok(!JSON.stringify(theirs).includes('고마웠던 순간'), '상대 응답 어디에도 내 글이 없다')
  // 상대는 고치거나 지울 수 없다
  assert.equal((await call('PATCH', `/api/heart-notes/${id}`, { token: t.partner, body: { text: '바꿈' }, now: T0 })).status, 404)
  assert.equal((await call('DELETE', `/api/heart-notes/${id}`, { token: t.partner, now: T0 })).status, 404)
  // 나는 고치고 지울 수 있다
  const edited = await call('PATCH', `/api/heart-notes/${id}`, { token: t.me, body: { text: '요즘 고마웠던 순간 하나' }, now: T0 })
  assert.equal(edited.data.myNote.text, '요즘 고마웠던 순간 하나')
  assert.equal((await call('DELETE', `/api/heart-notes/${id}`, { token: t.me, now: T0 })).data.myNote, null)
  assert.equal((await view(t.me, card.id, T0)).data.myNote, null)
})

test('다음 카드가 속마음 카드로: 두 사람에게 공개, 쓴 사람 표시, 열린 뒤에는 고칠 수 없음, 단계로 세지 않음', async () => {
  const t = await space()
  const s1 = (await current(t.me, T0)).data.card
  await finish(t, s1, T0)
  const id = (await leave(t.me, '주말에 같이 해 보고 싶은 것', T0)).data.myNote.id
  const opened = await next(t.partner, s1.id, T0 + 1000) // 상대가 열어도 내 글이 나온다
  assert.equal(opened.status, 201)
  const heart = opened.data.card
  assert.equal(heart.kind, 'heart')
  assert.equal(heart.category, 'heart')
  assert.equal(heart.level, null)
  assert.equal(heart.question.text, '주말에 같이 해 보고 싶은 것')
  assert.deepEqual([heart.question.author, heart.question.authorName], ['partner', '나'])
  const mine = (await view(t.me, heart.id, T0 + 1000)).data.card.question
  assert.deepEqual([mine.author, mine.authorName], ['me', '나'])
  assert.equal((await call('PATCH', `/api/heart-notes/${id}`, { token: t.me, body: { text: '바꿈' }, now: T0 + 2000 })).data.error, 'NOTE_USED')
  assert.equal((await call('DELETE', `/api/heart-notes/${id}`, { token: t.me, now: T0 + 2000 })).data.error, 'NOTE_USED')
  assert.equal((await view(t.me, heart.id, T0 + 2000)).data.myNote, null, '열린 뒤에는 남긴 목록에서 빠짐')
  // 하루 N장에 포함
  assert.equal(opened.data.day.count, 2)
  assert.equal(await level(t.me, T0 + 2000), 1, '속마음 카드는 단계를 바꾸지 않음')
})

test('두 사람이 모두 남기면 먼저 남긴 것부터, 나중 것은 그다음 카드로', async () => {
  const t = await space()
  await call('PATCH', '/api/spaces/options', { token: t.me, body: { dailyLimit: 5 }, now: T0 })
  let card = (await current(t.me, RESET_DAY2 + H)).data.card // 하루 5장이 적용되는 다음 날
  let now = RESET_DAY2 + H
  await finish(t, card, now)
  await leave(t.partner, '상대가 먼저 남긴 이야기', now)
  await leave(t.me, '내가 나중에 남긴 이야기', now + 10)
  const seq = []
  for (let i = 0; i < 3; i++) {
    now += 60_000
    card = (await next(t.me, card.id, now)).data.card
    seq.push(card.kind === 'heart' ? card.question.text : 'service')
    await finish(t, card, now)
  }
  assert.deepEqual(seq, ['상대가 먼저 남긴 이야기', '내가 나중에 남긴 이야기', 'service'])
})

test('내가 남기는 사이 상대가 먼저 [다음 카드 열기]를 눌러도, 내 글은 사라지지 않고 그다음 카드로', async () => {
  const t = await space()
  const s1 = (await current(t.me, T0)).data.card
  await finish(t, s1, T0)
  // 상대가 먼저 연다(아직 남긴 글 없음 → 서비스 카드)
  const s2 = (await next(t.partner, s1.id, T0 + 1000)).data.card
  assert.equal(s2.kind, 'service')
  // 그 뒤에 내가 저장(예전 카드 화면에서 쓰던 글)
  assert.equal((await leave(t.me, '늦게 저장한 이야기', T0 + 2000)).status, 201)
  // 늦게 [다음 카드 열기]를 눌러도 에러 없이 s2로, 글은 그대로 남아 있음
  const late = await next(t.me, s1.id, T0 + 3000)
  assert.equal(late.data.card.id, s2.id)
  assert.equal(late.data.myNote.text, '늦게 저장한 이야기')
  // s2를 마친 다음 카드가 내 속마음 카드
  await finish(t, s2, T0 + 4000)
  const h = (await next(t.partner, s2.id, T0 + 5000)).data.card
  assert.deepEqual([h.kind, h.question.text], ['heart', '늦게 저장한 이야기'])
})

test('속마음 카드 뒤에 고른 깊이는 다음 서비스 카드에 적용, 그 전에 고른 깊이도 이어짐', async () => {
  // (1) 속마음 카드에서 둘 다 '깊게' → 다음 서비스 카드 2단계
  let t = await space()
  let s1 = (await current(t.me, T0)).data.card
  await finish(t, s1, T0)
  await leave(t.me, '속마음', T0)
  const h = (await next(t.me, s1.id, T0 + 1000)).data.card
  await finish(t, h, T0 + 1000)
  await call('POST', `/api/cards/${h.id}/depth`, { token: t.partner, body: { choice: 'deeper' }, now: T0 + 1000 })
  const s2 = (await next(t.me, h.id, T0 + 2000, 'deeper')).data.card
  assert.equal(s2.kind, 'service')
  assert.equal(await level(t.me, T0 + 2000), 2)
  // (2) 서비스 카드에서 둘 다 '깊게' 고르고, 속마음 카드에서는 아무도 안 고름 → 그래도 2단계
  t = await space()
  s1 = (await current(t.me, T0)).data.card
  await finish(t, s1, T0)
  await call('POST', `/api/cards/${s1.id}/depth`, { token: t.me, body: { choice: 'deeper' }, now: T0 })
  await call('POST', `/api/cards/${s1.id}/depth`, { token: t.partner, body: { choice: 'deeper' }, now: T0 })
  await leave(t.partner, '속마음', T0)
  const h2 = (await next(t.me, s1.id, T0 + 1000)).data.card
  assert.equal(await level(t.me, T0 + 1000), 1, '속마음 카드가 올 때는 단계 그대로')
  await finish(t, h2, T0 + 1000)
  await next(t.me, h2.id, T0 + 2000)
  assert.equal(await level(t.me, T0 + 2000), 2)
})

test('새벽 4시 자동 도착 카드도 남긴 속마음이 있으면 속마음 카드', async () => {
  const t = await space()
  const s1 = (await current(t.me, T0)).data.card
  await finish(t, s1, T0)
  await leave(t.me, '내일 아침에 열릴 이야기', T0 + 1000)
  const morning = (await current(t.partner, RESET_DAY2 + H)).data.card
  assert.deepEqual([morning.kind, morning.question.text, morning.arrivedAt], ['heart', '내일 아침에 열릴 이야기', RESET_DAY2])
})
