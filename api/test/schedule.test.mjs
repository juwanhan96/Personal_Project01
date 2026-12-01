// 8단계 카드 규칙 테스트: 하루(새벽 4시), 하루 N장, 다음 카드, 24시간 마감, 깊이 조절, 단계 섞기.
// X-Debug-Now로 시각을 바꿔 가며 확인한다. 먼저 `npm run dev:api`(DEV_TOOLS=1)를 켠다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787'
const H = 60 * 60 * 1000
const DAY = 24 * H
// 기준 시각: 2030-01-10 10:00 (한국 시각)
const T0 = Date.parse('2030-01-10T10:00:00+09:00')
const RESET_DAY2 = Date.parse('2030-01-11T04:00:00+09:00')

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

async function space(relation = 'couple', now = T0) {
  const { data } = await call('POST', '/api/dev/test-space', { body: { relation }, now })
  return data.tokens
}

function answerBody(card) {
  return card.question.type === 'choice' ? { choiceId: card.question.choices[0].id } : { text: '답' }
}

async function answerBoth(tokens, card, now) {
  for (const token of [tokens.me, tokens.partner]) {
    const r = await call('POST', `/api/cards/${card.id}/answers`, { token, body: answerBody(card), now })
    assert.equal(r.status, 201, JSON.stringify(r.data))
  }
}

const current = (token, now) => call('GET', '/api/cards/current', { token, now })
const next = (token, now) => call('POST', '/api/cards/next', { token, now })
const vote = (token, card, choice, now) => call('POST', `/api/cards/${card.id}/depth`, { token, body: { choice }, now })
const level = async (token, now) => (await call('GET', '/api/spaces/me', { token, now })).data.space.currentLevel

test('하루 N장: 첫 카드 자동 도착, 다음 카드는 둘 다 답한 뒤에, 3장이면 끝, 새벽 4시에 새 카드', async () => {
  const t = await space()
  const first = await current(t.me, T0)
  assert.equal(first.data.card.arrivedAt, T0, '공간을 만든 날 첫 카드는 만든 시각에 도착')
  assert.deepEqual([first.data.day.count, first.data.day.limit, first.data.day.canOpenNext], [1, 3, false])
  assert.equal(first.data.day.nextResetAt, RESET_DAY2)

  // 지금 카드를 둘 다 답하기 전에는 다음 카드 불가
  assert.equal((await next(t.me, T0)).data.error, 'CARD_IN_PROGRESS')
  await answerBoth(t, first.data.card, T0)

  let card = first.data.card
  for (const n of [2, 3]) {
    const now = T0 + n * 60_000
    assert.equal((await current(t.me, now)).data.day.canOpenNext, true)
    const r = await next(t.partner, now) // 누구나 열 수 있다
    assert.equal(r.status, 201)
    assert.equal(r.data.card.arrivedAt, now, '[다음 카드 열기]를 누른 시각에 도착')
    assert.equal(r.data.day.count, n)
    card = r.data.card
    await answerBoth(t, card, now)
  }
  const full = await next(t.me, T0 + 10 * 60_000)
  assert.equal(full.status, 409)
  assert.equal(full.data.error, 'DAILY_LIMIT')
  assert.equal((await current(t.me, T0 + 10 * 60_000)).data.day.canOpenNext, false)

  // 다음 날 새벽 3시 59분: 아직 같은 하루
  assert.equal((await current(t.me, RESET_DAY2 - 60_000)).data.card.id, card.id)
  // 새벽 4시 이후: 새 카드가 4시 도착으로 기록된다
  const day2 = await current(t.me, RESET_DAY2 + 3 * H)
  assert.notEqual(day2.data.card.id, card.id)
  assert.equal(day2.data.card.arrivedAt, RESET_DAY2)
  assert.equal(day2.data.card.closesAt, RESET_DAY2 + DAY)
  assert.equal(day2.data.day.count, 1)
})

test('두 사람이 동시에 [다음 카드 열기]를 눌러도 한 장만 생긴다', async () => {
  const t = await space()
  const { data } = await current(t.me, T0)
  await answerBoth(t, data.card, T0)
  // 화면처럼 '보고 있던 카드(fromCardId)'를 함께 보낸다. 없으면 늦게 처리된 요청이 새 카드를 기준으로 판단해 409가 될 수 있다
  const from = { fromCardId: data.card.id }
  const [a, b] = await Promise.all([
    call('POST', '/api/cards/next', { token: t.me, body: from, now: T0 + 1000 }),
    call('POST', '/api/cards/next', { token: t.partner, body: from, now: T0 + 1000 }),
  ])
  assert.equal(a.data.card.id, b.data.card.id)
  assert.equal((await current(t.me, T0 + 2000)).data.day.count, 2)
})

test('한 사람이라도 답하지 않고 24시간이 지나면 닫히고, 다음 카드는 한 단계 가볍게', async () => {
  const t = await space()
  await call('POST', '/api/dev/level', { token: t.me, body: { level: 3 }, now: T0 })
  const { data } = await current(t.me, T0)
  await call('POST', `/api/cards/${data.card.id}/answers`, { token: t.me, body: answerBody(data.card), now: T0 })
  // 도착 후 24시간: 닫힘. 쓴 답은 작성자만 다시 본다
  const closed = await call('GET', `/api/cards/${data.card.id}`, { token: t.me, now: data.card.closesAt })
  assert.equal(closed.data.card.status, 'closed')
  assert.ok(closed.data.me.answer)
  assert.equal(closed.data.partner.answer, null)
  const theirs = await call('GET', `/api/cards/${data.card.id}`, { token: t.partner, now: data.card.closesAt })
  assert.equal(theirs.data.partner.answer, null, '답하지 않은 사람도 상대 답을 볼 수 없다')
  // 다음 카드는 3 → 2단계
  await current(t.me, T0 + DAY)
  assert.equal(await level(t.me, T0 + DAY), 2)
})

test('깊이 조절: 두 사람 중 낮은 쪽, 고르지 않으면 지금 정도로, 하루 한 단계까지만 올라감', async () => {
  const t = await space()
  let { data } = await current(t.me, T0)
  let now = T0

  // 둘 다 답하기 전에는 고를 수 없다
  assert.equal((await vote(t.me, data.card, 'deeper', now)).status, 403)
  await answerBoth(t, data.card, now)
  assert.equal((await vote(t.me, data.card, 'deepest', now)).status, 400)

  // 나만 '깊게', 상대는 안 고름 → 지금 정도로 → 1단계 유지
  const mine = await vote(t.me, data.card, 'deeper', now)
  assert.equal(mine.data.me.depth, 'deeper')
  const theirsView = await call('GET', `/api/cards/${data.card.id}`, { token: t.partner, now })
  assert.equal(theirsView.data.me.depth, null)
  assert.ok(!JSON.stringify(theirsView.data).includes('deeper'), '상대의 선택은 응답 어디에도 없다')
  now += 60_000
  data = (await next(t.me, now)).data
  assert.equal(await level(t.me, now), 1)

  // 둘 다 '깊게' → 2단계
  await answerBoth(t, data.card, now)
  await vote(t.me, data.card, 'deeper', now)
  await vote(t.partner, data.card, 'deeper', now)
  now += 60_000
  data = (await next(t.me, now)).data
  assert.equal(await level(t.me, now), 2)

  // 같은 날 다시 둘 다 '깊게'였다가, 나는 마음을 바꿔 '가볍게' → 낮은 쪽 = 가볍게
  await answerBoth(t, data.card, now)
  await vote(t.me, data.card, 'deeper', now)
  await vote(t.partner, data.card, 'deeper', now)
  await vote(t.me, data.card, 'lighter', now)
  now = RESET_DAY2 + H
  data = (await current(t.me, now)).data // 다음 날 첫 카드에 적용
  assert.equal(await level(t.me, now), 1)

  // 다음 날: 둘 다 '깊게' → 2단계
  await answerBoth(t, data.card, now)
  await vote(t.me, data.card, 'deeper', now)
  await vote(t.partner, data.card, 'deeper', now)
  now += 60_000
  data = (await next(t.me, now)).data
  assert.equal(await level(t.me, now), 2)
  // 같은 날 또 둘 다 '깊게' → 하루 한 단계라 2단계 그대로
  await answerBoth(t, data.card, now)
  await vote(t.me, data.card, 'deeper', now)
  await vote(t.partner, data.card, 'deeper', now)
  now += 60_000
  await next(t.me, now)
  assert.equal(await level(t.me, now), 2)
})

test('커플 결혼 준비 중: 공간 생성 후 처음 3일은 하루에 여러 단계 올라갈 수 있다', async () => {
  const t = await space('couple')
  await call('PATCH', '/api/spaces/options', { token: t.me, body: { wedding: true }, now: T0 })
  await call('PATCH', '/api/spaces/options', { token: t.partner, body: { wedding: true }, now: T0 })
  let { data } = await current(t.me, T0)
  let now = T0
  for (const expected of [2, 3]) {
    await answerBoth(t, data.card, now)
    await vote(t.me, data.card, 'deeper', now)
    await vote(t.partner, data.card, 'deeper', now)
    now += 60_000
    data = (await next(t.me, now)).data
    assert.equal(await level(t.me, now), expected, `같은 날 ${expected}단계까지`)
  }
})

test('하루 카드 수 변경은 다음 날부터, 상대에게 알림', async () => {
  const t = await space()
  const r = await call('PATCH', '/api/spaces/options', { token: t.me, body: { dailyLimit: 1 }, now: T0 })
  assert.deepEqual([r.data.space.dailyLimit, r.data.space.dailyLimitNext], [3, 1])
  assert.equal((await call('PATCH', '/api/spaces/options', { token: t.me, body: { dailyLimit: 9 }, now: T0 })).status, 400)
  const { data } = await current(t.me, T0)
  assert.equal(data.day.limit, 3, '오늘은 그대로 3장')
  const partner = await call('GET', '/api/spaces/me', { token: t.partner, now: T0 })
  assert.ok(
    partner.data.notices.some((n) => n.type === 'option_changed' && n.payload.option === 'dailyLimit' && n.payload.value === 1),
  )
  // 다음 날: 1장
  const day2 = await current(t.me, RESET_DAY2 + H)
  assert.equal(day2.data.day.limit, 1)
  await answerBoth(t, day2.data.card, RESET_DAY2 + H)
  assert.equal((await next(t.me, RESET_DAY2 + 2 * H)).data.error, 'DAILY_LIMIT')
})

test('아직 답할 수 있는 지난 카드: 다음 날 첫 카드가 와도 목록에 남는다', async () => {
  const t = await space()
  const { data } = await current(t.me, T0)
  await answerBoth(t, data.card, T0)
  // 밤 11시에 연 카드
  const late = (await next(t.me, Date.parse('2030-01-10T23:00:00+09:00'))).data.card
  // 다음 날 새벽 5시: 첫 카드가 왔지만 어젯밤 카드도 아직 24시간 안
  const morning = (await current(t.me, RESET_DAY2 + H)).data
  assert.notEqual(morning.card.id, late.id)
  assert.deepEqual(
    morning.pending.map((p) => p.id),
    [late.id],
  )
  // 24시간이 지나면 목록에서 빠진다
  const after = (await current(t.me, late.closesAt)).data
  assert.deepEqual(after.pending, [])
})

test('하위 단계 섞기: 3단계에서 1·2단계가 섞이지만 연속 두 번은 나오지 않고, 현재 단계는 그대로', async () => {
  const t = await space()
  await call('PATCH', '/api/spaces/options', { token: t.me, body: { dailyLimit: 5 }, now: T0 })
  await call('POST', '/api/dev/level', { token: t.me, body: { level: 3 }, now: T0 })
  let now = RESET_DAY2 + H // 하루 5장이 적용되는 다음 날부터
  let { data } = await current(t.me, now)
  const levels = []
  while (levels.length < 30) {
    levels.push(data.card.level)
    await answerBoth(t, data.card, now)
    now += 60_000
    const r = await next(t.me, now)
    if (r.status === 409) {
      now += DAY // 하루 5장을 다 쓰면 다음 날로
      data = (await current(t.me, now)).data
    } else data = r.data
  }
  assert.equal(await level(t.me, now), 3, '섞여 나온 카드는 현재 단계를 바꾸지 않는다')
  for (let i = 1; i < levels.length; i++) {
    assert.ok(!(levels[i] < 3 && levels[i - 1] < 3), `하위 카드 연속: ${levels.join(',')}`)
  }
  assert.ok(
    levels.some((l) => l < 3),
    `30장 중 하위 단계가 한 번은 나와야 한다: ${levels.join(',')}`,
  )
  console.log(`  단계 순서: ${levels.join(',')}`)
})

test('버그 4/3장: 시각 이동으로 앞날 카드를 받은 뒤 되돌아와도 오늘 장수·지금 카드·하루 수가 어긋나지 않는다', async () => {
  const t = await space()
  // 오늘 3장을 모두 나눈다
  let { data } = await current(t.me, T0)
  for (let i = 1; i <= 3; i++) {
    await answerBoth(t, data.card, T0 + i * 60_000)
    if (i < 3) data = (await next(t.me, T0 + i * 60_000 + 1)).data
  }
  const lastToday = data.card.id
  // 하루 카드 수를 내일부터 5장으로
  await call('PATCH', '/api/spaces/options', { token: t.me, body: { dailyLimit: 5 }, now: T0 + H })
  // +1일로 이동해 내일 카드를 받는다 (앞날에 카드가 생긴다)
  const tomorrow = (await current(t.me, T0 + DAY)).data
  assert.notEqual(tomorrow.card.id, lastToday)
  assert.deepEqual([tomorrow.day.count, tomorrow.day.limit], [1, 5])
  await answerBoth(t, tomorrow.card, T0 + DAY)
  // 되돌아오면: 오늘 3/3장, 지금 카드는 오늘의 마지막 카드, 하루 수는 아직 3장(내일부터 5장)
  const back = (await current(t.me, T0 + 2 * H)).data
  assert.deepEqual([back.day.count, back.day.limit, back.day.limitNext], [3, 3, 5], JSON.stringify(back.day))
  assert.equal(back.card.id, lastToday)
  assert.equal(back.day.canOpenNext, false)
  assert.equal((await next(t.me, T0 + 2 * H)).data.error, 'DAILY_LIMIT')
  const me = (await call('GET', '/api/spaces/me', { token: t.me, now: T0 + 2 * H })).data.space
  assert.deepEqual([me.dailyLimit, me.dailyLimitNext], [3, 5])
})

test('다음 카드 흐름: 두 사람에게 같은 상태(follow), 누가 먼저 열어도 에러 없이 같은 카드', async () => {
  const t = await space()
  const view = (token, id, now) => call('GET', `/api/cards/${id}`, { token, now })
  const nextFrom = (token, id, depth, now) => call('POST', '/api/cards/next', { token, body: { fromCardId: id, depth }, now })
  let now = T0
  const card1 = (await current(t.me, now)).data.card
  // 둘 다 답하기 전: 두 사람 모두 waiting
  assert.equal((await view(t.me, card1.id, now)).data.follow.state, 'waiting')
  await answerBoth(t, card1, now)
  // 둘 다 답한 뒤: 두 사람 모두 can_open (같은 버튼)
  for (const token of [t.me, t.partner]) assert.deepEqual((await view(token, card1.id, now)).data.follow, { state: 'can_open' })

  // 상대가 먼저 연다
  now += 60_000
  const opened = await nextFrom(t.partner, card1.id, 'same', now)
  assert.equal(opened.status, 201)
  const card2 = opened.data.card
  // 내 화면(card1): "상대가 다음 카드를 열었어요" + 그 카드 id
  const mine = (await view(t.me, card1.id, now)).data.follow
  assert.deepEqual(mine, { state: 'opened', openedBy: 'partner', cardId: card2.id, partnerName: '상대' })
  assert.deepEqual((await view(t.partner, card1.id, now)).data.follow, { state: 'opened', openedBy: 'me', cardId: card2.id })
  // 내가 늦게 눌러도 에러 없이 같은 카드로
  const late = await nextFrom(t.me, card1.id, 'deeper', now + 1000)
  assert.equal(late.status, 200)
  assert.equal(late.data.card.id, card2.id)

  // 오늘 카드를 다 쓰면 두 사람 모두 done_today
  await answerBoth(t, card2, now)
  const card3 = (await nextFrom(t.me, card2.id, undefined, now + 2000)).data.card
  await answerBoth(t, card3, now + 3000)
  for (const token of [t.me, t.partner]) {
    assert.deepEqual((await view(token, card3.id, now + 4000)).data.follow, { state: 'done_today', bonusLeft: 2 })
  }
  // 날이 바뀌어 새 카드가 오면: 자동 도착
  await current(t.me, RESET_DAY2 + H)
  const f = (await view(t.partner, card3.id, RESET_DAY2 + H)).data.follow
  assert.equal(f.state, 'opened')
  assert.equal(f.openedBy, 'auto')
})

test('[다음 카드 열기]를 누를 때 보낸 깊이 선택이 반영된다 (상대가 안 골랐으면 지금 정도로)', async () => {
  // 상대가 '깊게'를 골라 둔 상태에서 내가 '깊게'로 열기 → 2단계
  const a = await space()
  let card = (await current(a.me, T0)).data.card
  await answerBoth(a, card, T0)
  await vote(a.partner, card, 'deeper', T0)
  await call('POST', '/api/cards/next', { token: a.me, body: { fromCardId: card.id, depth: 'deeper' }, now: T0 + 1000 })
  assert.equal(await level(a.me, T0 + 1000), 2)
  // 상대가 안 고른 상태에서 내가 '깊게'로 열기 → 낮은 쪽(지금 정도로) → 1단계 그대로
  const b = await space()
  card = (await current(b.me, T0)).data.card
  await answerBoth(b, card, T0)
  await call('POST', '/api/cards/next', { token: b.me, body: { fromCardId: card.id, depth: 'deeper' }, now: T0 + 1000 })
  assert.equal(await level(b.me, T0 + 1000), 1)
  // 잘못된 깊이 값은 400
  assert.equal((await call('POST', '/api/cards/next', { token: b.me, body: { depth: 'deepest' }, now: T0 + 2000 })).status, 400)
})

test('상대가 들어오기 전: 첫 카드의 24시간과 하루 초기화가 멈추고, 들어온 순간부터 24시간 시작', async () => {
  const made = (await call('POST', '/api/spaces', { body: { nickname: '하나', relation: 'couple' }, now: T0 })).data
  const first = (await current(made.token, T0)).data
  assert.equal(first.card.paused, true)
  assert.equal(first.follow.state, 'waiting')
  // 만든 사람은 미리 답할 수 있다. 30시간이 지나도 닫히지 않는다
  const ans = await call('POST', `/api/cards/${first.card.id}/answers`, { token: made.token, body: answerBody(first.card), now: T0 + 30 * H })
  assert.equal(ans.status, 201)
  assert.equal(ans.data.card.status, 'open')
  // 이틀이 지나도 새 카드가 오지 않는다(하루 초기화 멈춤)
  const later = (await current(made.token, T0 + 2 * DAY)).data
  assert.equal(later.card.id, first.card.id)
  assert.equal(later.card.paused, true)
  // 상대가 들어온 순간 = 첫 카드 도착 시각, 그때부터 24시간
  const joinAt = T0 + 2 * DAY + 3 * H
  const b = (await call('POST', '/api/spaces/join', { body: { inviteCode: made.space.inviteCode, nickname: '둘' }, now: joinAt })).data
  const after = (await current(b.token, joinAt + 1000)).data
  assert.equal(after.card.id, first.card.id)
  assert.equal(after.card.paused, false)
  assert.equal(after.card.arrivedAt, joinAt)
  assert.equal(after.card.closesAt, joinAt + DAY)
  assert.equal(after.day.count, 1)
  assert.equal(after.partner.submitted, true, '미리 쓴 답은 그대로')
  // 24시간이 지나면 이제는 닫힌다
  assert.equal((await call('GET', `/api/cards/${first.card.id}`, { token: b.token, now: joinAt + DAY })).data.card.status, 'closed')
})

test('공간의 첫 카드는 섞기 없이 관계의 시작 단계(부부 2단계, 커플·부모와 자녀 1단계)', async () => {
  for (const [relation, expected] of [['married', 2], ['couple', 1], ['parent_child', 1]]) {
    for (let i = 0; i < 6; i++) {
      const s = (await call('POST', '/api/spaces', { body: { nickname: '하나', relation, options: { adultChild: true } }, now: T0 })).data
      assert.equal(s.space.currentLevel, expected, `${relation} 현재 단계`)
      const { card } = (await current(s.token, T0)).data
      assert.equal(card.level, expected, `${relation} 첫 카드 단계 (섞이지 않아야 함)`)
    }
  }
})
