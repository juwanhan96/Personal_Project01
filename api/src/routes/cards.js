import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { BONUS_PER_DAY } from '../lib/schedule.js'
import { getNow } from '../lib/time.js'
import { validateAnswer } from '../lib/answer.js'
import {
  arriveCard,
  cardQuestion,
  cardStatus,
  cardViewFor,
  countBonusToday,
  countToday,
  dayInfo,
  ensureTodayCard,
  followFor,
  getCardInSpace,
  getLatestCard,
  myPendingNote,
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
  // 두 사람 화면의 '다음 카드' 자리는 이 값 하나로만 그린다
  view.follow = await followFor(db, space, card, member, now)
  if (view.follow.state === 'opened' && view.follow.openedBy === 'partner') {
    view.follow.partnerName = (
      await db.prepare('SELECT nickname FROM members WHERE space_id = ? AND id <> ?').bind(space.id, member.id).first()
    )?.nickname
  }
  view.pending = await pendingCards(db, space.id, latest?.id, member.id, now)
  // 내가 남긴, 아직 열리지 않은 속마음(쓴 사람에게만). 상대가 남긴 글은 카드가 열리기 전까지 보내지 않는다
  view.myNote = await myPendingNote(db, member)
  return c.json(view, status)
}

// 깊이 선택 저장(다시 고르면 바뀐다). 둘 다 답한 서비스 카드에만.
async function saveDepth(db, card, member, choice, now) {
  await db
    .prepare(
      `INSERT INTO depth_votes (card_id, member_id, choice, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (card_id, member_id) DO UPDATE SET choice = excluded.choice, created_at = excluded.created_at`,
    )
    .bind(card.id, member.id, choice, now)
    .run()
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
// body: { fromCardId: 지금 보고 있는 카드, depth?: 내 깊이 선택 }
// fromCardId가 없으면 '지금 카드'를 기준으로 하는데, 두 사람이 동시에 누르면 늦게 처리된 쪽이 새 카드를 기준으로 판단해 409가 될 수 있다.
// 화면은 항상 fromCardId를 보낸다.
// - 누르면 내 깊이 선택이 함께 저장된다(상대가 안 골랐으면 '지금 정도로')
// - 상대가 먼저 열었거나 날이 바뀌어 새 카드가 이미 있으면, 에러 없이 그 카드를 돌려준다(누가 눌러도 같은 결과)
cards.post('/next', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const space = await loadSpace(c)
  const body = await readJson(c)

  const from = body.fromCardId
    ? await getCardInSpace(db, body.fromCardId, space.id)
    : await getLatestCard(db, space.id, now)
  if (!from) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  if (body.depth !== undefined) {
    if (!DEPTH_CHOICES.includes(body.depth)) return fail(c, 400, 'INVALID_DEPTH', '가볍게 / 지금 정도로 / 조금 더 깊게 중에 골라 주세요.')
    // 보너스 카드는 단계로 세지 않으므로 깊이를 저장하지 않는다
    if (from.both_answered_at && from.is_bonus !== 1) await saveDepth(db, from, member, body.depth, now)
  }

  // 날이 바뀌었으면 오늘 첫 카드가 곧 다음 카드다
  const daily = await ensureTodayCard(db, space, now)
  if (daily) return respond(c, daily, 201)

  // 이 카드 뒤에 이미 새 카드가 있으면(상대가 먼저 열었으면) 그 카드로
  const latest = await getLatestCard(db, space.id, now)
  if (latest.arrived_at > from.arrived_at) return respond(c, latest)

  if (cardStatus(from, now) === 'open') {
    return fail(c, 409, 'CARD_IN_PROGRESS', '지금 카드를 두 사람이 모두 답하면 다음 카드를 열 수 있어요.')
  }
  const doneToday = (await countToday(db, space.id, now)) >= space.daily_limit
  // 보너스 카드: 오늘 카드를 다 쓴 뒤에만, 하루 BONUS_PER_DAY장까지(카드 규칙 11)
  if (body.bonus === true) {
    if (!doneToday) return fail(c, 409, 'NOT_DONE_TODAY', '오늘 카드를 먼저 나눠 주세요.')
    if ((await countBonusToday(db, space.id, now)) >= BONUS_PER_DAY) {
      return fail(c, 409, 'BONUS_LIMIT', '오늘은 더 나눌 카드가 없어요. 내일 새벽 4시에 새 카드가 와요.')
    }
  } else if (doneToday) {
    return fail(c, 409, 'DAILY_LIMIT', '오늘 카드는 여기까지예요. 내일 새벽 4시에 새 카드가 와요.')
  }
  const card = await arriveCard(db, space, now, {
    mode: body.bonus === true ? 'bonus' : 'next',
    afterArrivedAt: latest.arrived_at,
    openedBy: member.id,
  })
  if (card) return respond(c, card, 201)

  // 동시에 눌러 상대 쪽이 먼저 들어갔으면 그 카드를 돌려준다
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
  if (!card.both_answered_at) return fail(c, 403, 'NOT_BOTH_ANSWERED', '두 사람 모두 답한 뒤에 고를 수 있어요.')
  if (card.is_bonus === 1) return fail(c, 400, 'BONUS_NO_DEPTH', '보너스 카드는 단계에 넣지 않아 깊이를 고르지 않아요.')
  const { choice } = await readJson(c)
  if (!DEPTH_CHOICES.includes(choice)) return fail(c, 400, 'INVALID_DEPTH', '가볍게 / 지금 정도로 / 조금 더 깊게 중에 골라 주세요.')
  await saveDepth(db, card, member, choice, getNow(c))
  return respond(c, card)
})

export default cards
