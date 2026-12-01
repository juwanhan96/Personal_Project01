// 10단계 답변 기록과 30일 자동 삭제 테스트. 먼저 `npm run dev:api`(DEV_TOOLS=1)를 켠다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787'
const H = 60 * 60 * 1000
const DAY = 24 * H
// 카드 도착: 2030-04-10 10:00 (한국). 그날 새벽 4시 + 30일 = 2030-05-10 04:00 에 답이 지워진다
const T0 = Date.parse('2030-04-10T10:00:00+09:00')
const PURGE_AT = Date.parse('2030-05-10T04:00:00+09:00')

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
const space = async () => (await call('POST', '/api/dev/test-space', { body: { relation: 'couple' }, now: T0 })).data.tokens
const current = (token, now) => call('GET', '/api/cards/current', { token, now })
const records = (token, now) => call('GET', '/api/records', { token, now })
const choiceCard = async (token, now) => (await call('POST', '/api/dev/next-card', { token, body: { type: 'choice' }, now })).data.card
const textCard = async (token, now) => (await call('POST', '/api/dev/next-card', { token, body: { type: 'text' }, now })).data.card

test('기록: 한 명이라도 안 답했으면 내 답만, 둘 다 답하면 열어본 뒤 서로의 답(서버 검사)', async () => {
  const t = await space()
  const one = await textCard(t.me, T0)
  await call('POST', `/api/cards/${one.id}/answers`, { token: t.me, body: { text: '나만 쓴 답' }, now: T0 })
  const both = await choiceCard(t.me, T0 + 1000)
  await call('POST', `/api/cards/${both.id}/answers`, {
    token: t.me,
    body: { choiceId: '__other', otherText: '직접 쓴 보기', note: '덧붙인 말' },
    now: T0 + 1000,
  })
  await call('POST', `/api/cards/${both.id}/answers`, { token: t.partner, body: { choiceId: both.question.choices[0].id, note: '상대 덧붙임' }, now: T0 + 1000 })

  const mineView = (await records(t.me, T0 + 2000)).data
  const r1 = mineView.items.find((i) => i.id === one.id)
  assert.equal(r1.me.answer.text, '나만 쓴 답')
  assert.equal(r1.partner.answer, null)
  assert.equal(r1.partner.canOpen, false)
  // 상대 기록 화면: 상대는 이 카드에 답하지 않았으므로 내 글이 어디에도 없다
  const theirsView = (await records(t.partner, T0 + 2000)).data
  assert.ok(!JSON.stringify(theirsView).includes('나만 쓴 답'))

  // 둘 다 답했지만 아직 열어보지 않음 → 상대 답 없음, 열 수 있음
  const r2 = mineView.items.find((i) => i.id === both.id)
  assert.equal(r2.partner.answer, null)
  assert.equal(r2.partner.canOpen, true)
  await call('POST', `/api/cards/${both.id}/open`, { token: t.me, now: T0 + 3000 })
  const r2b = (await records(t.me, T0 + 3000)).data.items.find((i) => i.id === both.id)
  assert.equal(r2b.partner.answer.note, '상대 덧붙임')
  assert.equal(r2b.me.answer.otherText, '직접 쓴 보기')
})

test('우리가 나눈 이야기 N개: 둘 다 답한 카드(속마음 포함), 미응답 제외', async () => {
  const t = await space()
  const s1 = (await current(t.me, T0)).data.card
  const body = s1.question.type === 'choice' ? { choiceId: s1.question.choices[0].id } : { text: '답' }
  for (const token of [t.me, t.partner]) await call('POST', `/api/cards/${s1.id}/answers`, { token, body, now: T0 })
  await call('POST', '/api/heart-notes', { token: t.me, body: { text: '속마음 하나' }, now: T0 })
  const h = (await call('POST', '/api/cards/next', { token: t.me, body: { fromCardId: s1.id }, now: T0 + 1000 })).data.card
  for (const token of [t.me, t.partner]) await call('POST', `/api/cards/${h.id}/answers`, { token, body: { text: '속마음 답' }, now: T0 + 1000 })
  const s3 = (await call('POST', '/api/cards/next', { token: t.me, body: { fromCardId: h.id }, now: T0 + 2000 })).data.card
  await call('POST', `/api/cards/${s3.id}/answers`, { token: t.me, body: s3.question.type === 'choice' ? { choiceId: s3.question.choices[0].id } : { text: '한쪽만' }, now: T0 + 2000 })
  assert.equal((await records(t.me, T0 + 3000)).data.storyCount, 2)
  assert.equal((await call('GET', '/api/spaces/me', { token: t.partner, now: T0 + 3000 })).data.storyCount, 2)
})

test('30일: 카드가 도착한 날부터 계산, D-1에만 경고, 지난 뒤에는 직접 쓴 글만 지우고 질문·보기는 남김', async () => {
  const t = await space()
  const card = await choiceCard(t.me, T0)
  const tc = await textCard(t.me, T0 + 1000)
  await call('POST', `/api/cards/${card.id}/answers`, { token: t.me, body: { choiceId: card.question.choices[1].id, note: '보기 덧붙임' }, now: T0 })
  await call('POST', `/api/cards/${tc.id}/answers`, { token: t.me, body: { text: '30일 뒤 지워질 글' }, now: T0 + 1000 })
  const item = async (now, id = card.id) => (await records(t.me, now)).data.items.find((i) => i.id === id)

  assert.equal((await item(T0)).purgeAt, PURGE_AT)
  // D-2: 경고 없음 / D-1(삭제 24시간 전부터): 경고 / 삭제 시각: 지워짐
  assert.equal((await item(PURGE_AT - DAY - 60_000)).dMinus1, false)
  assert.equal((await item(PURGE_AT - DAY)).dMinus1, true)
  assert.equal((await item(PURGE_AT - 60_000)).dMinus1, true)
  const after = await item(PURGE_AT + 60_000)
  assert.deepEqual([after.dMinus1, after.purged, after.me.answer.note], [false, true, null], 'Cron 전이어도 응답에서는 글을 빼고')
  assert.equal(after.me.answer.choiceId, card.question.choices[1].id, '고른 보기는 남김')
  assert.equal(after.question.text, card.question.text, '질문 기록은 남김')

  // Cron(정리 작업) 실행 → DB에서 실제로 지워졌는지: 삭제 전 시각으로 다시 봐도 글이 없다
  const r = (await call('POST', '/api/dev/purge', { now: PURGE_AT + 60_000 })).data
  assert.ok(r.purgedAnswers >= 2)
  const before = await item(T0 + 5000, tc.id)
  assert.equal(before.me.answer.text, null, 'DB에서 직접 쓴 글이 지워짐')
  assert.equal((await item(T0 + 5000)).me.answer.choiceId, card.question.choices[1].id)
  assert.equal((await item(T0 + 5000)).me.answer.note, null)
})

test('답하지 않고 닫힌 보너스 카드는 기록에 나오지 않고 정리 작업에서 지워진다', async () => {
  const t = await space()
  let card = (await current(t.me, T0)).data.card
  for (let i = 1; i <= 3; i++) {
    const body = card.question.type === 'choice' ? { choiceId: card.question.choices[0].id } : { text: '답' }
    for (const token of [t.me, t.partner]) await call('POST', `/api/cards/${card.id}/answers`, { token, body, now: T0 + i })
    if (i < 3) card = (await call('POST', '/api/cards/next', { token: t.me, body: { fromCardId: card.id }, now: T0 + i * 10 })).data.card
  }
  const bonus = (await call('POST', '/api/cards/next', { token: t.me, body: { fromCardId: card.id, bonus: true }, now: T0 + 100 })).data.card
  assert.ok((await records(t.me, T0 + 200)).data.items.some((i) => i.id === bonus.id), '오늘(진행 중)은 보임')
  const nextDay = bonus.closesAt + H
  assert.ok(!(await records(t.me, nextDay)).data.items.some((i) => i.id === bonus.id), '닫히면 보이지 않음')
  const r = (await call('POST', '/api/dev/purge', { now: nextDay })).data
  assert.ok(r.removedBonusCards >= 1)
  assert.equal((await call('GET', `/api/cards/${bonus.id}`, { token: t.me, now: nextDay })).status, 404, '카드가 지워짐')
})
