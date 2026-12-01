import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { validateAnswer } from '../lib/answer.js'
import { cardQuestion, cardViewFor, createServiceCard, getCardInSpace, getLatestCard } from '../lib/cards.js'

const cards = new Hono()
cards.use('*', requireMember)

// 지금 카드. 아직 한 장도 없으면 첫 카드를 도착시킨다.
// (하루 N장·새벽 4시 초기화·다음 카드 열기는 8단계에서 이 자리를 바꾼다)
cards.get('/current', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  let card = await getLatestCard(db, member.space_id)
  if (!card) {
    const space = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first()
    card = await createServiceCard(db, space, now)
    if (!card) return fail(c, 404, 'NO_QUESTION', '지금 조건에 맞는 질문이 없어요.')
  }
  return c.json(await cardViewFor(db, card, member, now))
})

cards.get('/:id', async (c) => {
  const member = c.get('member')
  const card = await getCardInSpace(c.env.DB, c.req.param('id'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  return c.json(await cardViewFor(c.env.DB, card, member, getNow(c)))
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

  const fresh = await getCardInSpace(db, card.id, member.space_id)
  return c.json(await cardViewFor(db, fresh, member, now), 201)
})

// [서로의 답 열어보기]. 두 사람 모두 제출하지 않았으면 서버가 거절한다.
cards.post('/:id/open', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const card = await getCardInSpace(db, c.req.param('id'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  if (!card.both_answered_at) {
    return fail(c, 403, 'NOT_BOTH_ANSWERED', '두 사람 모두 답을 제출하면 함께 열어볼 수 있어요.')
  }
  await db
    .prepare('UPDATE answers SET opened_at = ? WHERE card_id = ? AND member_id = ? AND opened_at IS NULL')
    .bind(now, card.id, member.id)
    .run()
  return c.json(await cardViewFor(db, card, member, now))
})

export default cards
