import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { validateAnswer } from '../lib/answer.js'
import {
  arriveServiceCard,
  cardQuestion,
  cardStatus,
  cardViewFor,
  countToday,
  dayInfo,
  ensureTodayCard,
  getCardInSpace,
  getLatestCard,
  pendingCards,
  withDailyLimit,
} from '../lib/cards.js'

const DEPTH_CHOICES = ['lighter', 'same', 'deeper']

const cards = new Hono()
cards.use('*', requireMember)

async function loadSpace(c) {
  const space = await c.env.DB.prepare('SELECT * FROM spaces WHERE id = ?').bind(c.get('member').space_id).first()
  return withDailyLimit(space, getNow(c))
}

// 카드 응답: 카드(공개 조건은 cardViewFor) + 하루 정보 + 아직 답할 수 있는 다른 카드
async function respond(c, card, status = 200) {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const space = await loadSpace(c)
  const latest = await getLatestCard(db, space.id, now)
  const view = await cardViewFor(db, card, member, now)
  view.card.isLatest = latest?.id === card.id
  view.day = await dayInfo(db, space, latest, now)
  view.pending = await pendingCards(db, space.id, latest?.id, member.id, now)
  return c.json(view, status)
}

// 지금 카드. 오늘 카드가 아직 없으면 그날 첫 카드가 도착한다(새벽 4시 도착으로 기록).
cards.get('/current', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const space = await loadSpace(c)
  await ensureTodayCard(db, space, now)
  const latest = await getLatestCard(db, space.id, now)
  if (!latest) return fail(c, 404, 'NO_QUESTION', '지금 조건에 맞는 질문이 없어요.')
  return respond(c, latest)
})

// [다음 카드 열기]: 지금 카드를 두 사람이 모두 답했거나 닫혔을 때, 하루 N장까지.
cards.post('/next', async (c) => {
  const db = c.env.DB
  const now = getNow(c)
  const space = await loadSpace(c)

  // 날이 바뀌었으면 오늘 첫 카드가 곧 다음 카드다
  const daily = await ensureTodayCard(db, space, now)
  if (daily) return respond(c, daily, 201)

  const latest = await getLatestCard(db, space.id, now)
  if (cardStatus(latest, now) === 'open') {
    return fail(c, 409, 'CARD_IN_PROGRESS', '지금 카드를 두 사람이 모두 답하면 다음 카드를 열 수 있어요.')
  }
  if ((await countToday(db, space.id, now)) >= space.daily_limit) {
    return fail(c, 409, 'DAILY_LIMIT', '오늘 나눌 카드는 여기까지예요. 새벽 4시에 새 카드가 도착해요.')
  }
  const card = await arriveServiceCard(db, space, now, { mode: 'next', afterArrivedAt: latest.arrived_at })
  if (card) return respond(c, card, 201)

  // 그 사이 상대가 먼저 열었으면 그 카드를 돌려준다
  const newer = await getLatestCard(db, space.id, now)
  if (newer.id !== latest.id) return respond(c, newer)
  return fail(c, 404, 'NO_QUESTION', '지금 조건에 맞는 질문이 없어요.')
})

cards.get('/:id', async (c) => {
  const card = await getCardInSpace(c.env.DB, c.req.param('id'), c.get('member').space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  return respond(c, card)
})

// 답 제출. 한 사람당 한 번, 도착 후 24시간 안에만.
cards.post('/:id/answers', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const card = await getCardInSpace(db, c.req.param('id'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  if (now >= card.closes_at) return fail(c, 410, 'CARD_CLOSED', '답할 수 있는 24시간이 지났어요.')

  const checked = validateAnswer(cardQuestion(card), await readJson(c))
  if (!checked.ok) return fail(c, 400, 'INVALID_ANSWER', checked.message)
  const a = checked.value

  try {
    // 답 넣기 + (두 번째 답이면) 카드에 "둘 다 답함" 시각 기록을 한 번에 실행한다.
    // 두 사람이 동시에 내도 각 요청의 두 번째 문장이 답 개수를 다시 세므로 빠짐없이 기록된다.
    await db.batch([
      db
        .prepare(
          `INSERT INTO answers (id, card_id, member_id, choice_id, text, other_text, note, submitted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), card.id, member.id, a.choiceId, a.text, a.otherText, a.note, now),
      db
        .prepare(
          `UPDATE cards SET both_answered_at = ?
           WHERE id = ? AND both_answered_at IS NULL
             AND (SELECT COUNT(*) FROM answers WHERE card_id = ?) >= 2`,
        )
        .bind(now, card.id, card.id),
    ])
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return fail(c, 409, 'ALREADY_SUBMITTED', '이미 답을 제출했어요.')
    throw e
  }

  return respond(c, await getCardInSpace(db, card.id, member.space_id), 201)
})

// [서로의 답 열어보기]. 두 사람 모두 제출하지 않았으면 서버가 거절한다.
cards.post('/:id/open', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const card = await getCardInSpace(db, c.req.param('id'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  if (!card.both_answered_at) {
    return fail(c, 403, 'NOT_BOTH_ANSWERED', '두 사람 모두 답을 제출하면 함께 열어볼 수 있어요.')
  }
  await db
    .prepare('UPDATE answers SET opened_at = ? WHERE card_id = ? AND member_id = ? AND opened_at IS NULL')
    .bind(getNow(c), card.id, member.id)
    .run()
  return respond(c, card)
})

// "다음엔 어떤 이야기를 나눠볼까요?" 가볍게 / 지금 정도로 / 조금 더 깊게.
// 두 사람 선택 중 낮은 쪽이 다음 카드에 적용된다. 상대의 선택은 응답에 넣지 않는다. 다시 고르면 바뀐다.
cards.post('/:id/depth', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const card = await getCardInSpace(db, c.req.param('id'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  if (card.kind !== 'service') return fail(c, 400, 'NOT_SERVICE_CARD', '속마음 카드는 깊이를 고르지 않아요.')
  if (!card.both_answered_at) return fail(c, 403, 'NOT_BOTH_ANSWERED', '두 사람 모두 답한 뒤에 고를 수 있어요.')
  const { choice } = await readJson(c)
  if (!DEPTH_CHOICES.includes(choice)) return fail(c, 400, 'INVALID_DEPTH', '가볍게 / 지금 정도로 / 조금 더 깊게 중에 골라 주세요.')
  await db
    .prepare(
      `INSERT INTO depth_votes (card_id, member_id, choice, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (card_id, member_id) DO UPDATE SET choice = excluded.choice, created_at = excluded.created_at`,
    )
    .bind(card.id, member.id, choice, getNow(c))
    .run()
  return respond(c, card)
})

export default cards
