import { ANSWER_WINDOW } from './time.js'
import { getQuestion, pickQuestion, publicQuestion } from './questions.js'
import { dayKey, dayStart, nextReset, planLevel } from './schedule.js'

export function cardStatus(card, now) {
  if (card.both_answered_at) return 'answered' // 두 사람 모두 답함 → 열어볼 수 있음
  if (now >= card.closes_at) return 'closed' // 24시간 지남
  return 'open'
}

// 카드에 대응하는 질문(속마음 카드는 글 하나짜리 주관식으로 본다)
export function cardQuestion(card) {
  if (card.kind === 'heart') {
    return { id: null, text: card.heart_text, type: 'text', category: 'heart', level: null }
  }
  return getQuestion(card.question_id)
}

export async function getLatestCard(db, spaceId) {
  return db.prepare('SELECT * FROM cards WHERE space_id = ? ORDER BY arrived_at DESC LIMIT 1').bind(spaceId).first()
}

export async function getCardInSpace(db, cardId, spaceId) {
  return db.prepare('SELECT * FROM cards WHERE id = ? AND space_id = ?').bind(cardId, spaceId).first()
}

async function usedQuestionIds(db, spaceId) {
  const { results } = await db
    .prepare('SELECT question_id FROM cards WHERE space_id = ? AND question_id IS NOT NULL ORDER BY arrived_at DESC')
    .bind(spaceId)
    .all()
  return results.map((r) => r.question_id)
}

// 하루 카드 수 변경은 다음 날부터: 적용할 날이 되었으면 바꿔 둔다
export async function syncDailyLimit(db, space, now) {
  if (space.daily_limit_next && space.daily_limit_next_from && space.daily_limit_next_from <= dayKey(now)) {
    await db
      .prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = NULL, daily_limit_next_from = NULL WHERE id = ?')
      .bind(space.daily_limit_next, space.id)
      .run()
    return { ...space, daily_limit: space.daily_limit_next, daily_limit_next: null, daily_limit_next_from: null }
  }
  return space
}

export async function countToday(db, spaceId, now) {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM cards WHERE space_id = ? AND arrived_at >= ?')
    .bind(spaceId, dayStart(now))
    .first()
  return row.n
}

// 서비스 카드 도착 (카드 규칙 1·4·5)
// mode 'daily': 그날 첫 카드. 초기화 시각(새벽 4시)에 도착한 것으로 기록한다. 오늘 카드가 하나도 없을 때만.
// mode 'next' : [다음 카드 열기]. afterArrivedAt 뒤로 새 카드가 없고, 오늘 카드 수가 하루 N장보다 적을 때만.
// 두 사람이 동시에 눌러도 한 장만 생기도록 조건을 INSERT 문 안에서 검사한다. 이미 생겼으면 null.
export async function arriveServiceCard(db, space, now, { mode, afterArrivedAt = 0 }) {
  const start = dayStart(now)
  const prev = await db
    .prepare("SELECT * FROM cards WHERE space_id = ? AND kind = 'service' ORDER BY arrived_at DESC LIMIT 1")
    .bind(space.id)
    .first()
  const votes = prev
    ? (await db.prepare('SELECT choice FROM depth_votes WHERE card_id = ?').bind(prev.id).all()).results
    : []
  const plan = planLevel({ space, prev, prevStatus: prev ? cardStatus(prev, now) : null, votes, now })

  const usedIds = await usedQuestionIds(db, space.id)
  let q = pickQuestion(space, { level: plan.cardLevel, usedIds })
  let mixed = plan.mixed
  if (!q && plan.cardLevel !== plan.level) {
    q = pickQuestion(space, { level: plan.level, usedIds })
    mixed = false
  }
  if (!q) return null

  const arrivedAt = mode === 'daily' ? Math.max(start, space.created_at) : now
  const card = {
    id: crypto.randomUUID(),
    space_id: space.id,
    kind: 'service',
    question_id: q.id,
    level: q.level,
    category: q.category,
    is_mixed: mixed ? 1 : 0,
    arrived_at: arrivedAt,
    closes_at: arrivedAt + ANSWER_WINDOW,
    both_answered_at: null,
  }
  const [where, params] =
    mode === 'daily'
      ? ['NOT EXISTS (SELECT 1 FROM cards WHERE space_id = ? AND arrived_at >= ?)', [space.id, start]]
      : [
          `NOT EXISTS (SELECT 1 FROM cards WHERE space_id = ? AND arrived_at > ?)
           AND (SELECT COUNT(*) FROM cards WHERE space_id = ? AND arrived_at >= ?) < ?`,
          [space.id, afterArrivedAt, space.id, start, space.daily_limit],
        ]
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO cards (id, space_id, kind, question_id, level, category, is_mixed, arrived_at, closes_at)
         SELECT ?, ?, 'service', ?, ?, ?, ?, ?, ? WHERE ${where}`,
      )
      .bind(card.id, space.id, card.question_id, card.level, card.category, card.is_mixed, card.arrived_at, card.closes_at, ...params),
    // 카드가 실제로 들어갔을 때만 공간의 현재 단계를 바꾼다
    db
      .prepare(
        `UPDATE spaces SET current_level = ?, level_raised_on = CASE WHEN ? = 1 THEN ? ELSE level_raised_on END
         WHERE id = ? AND EXISTS (SELECT 1 FROM cards WHERE id = ?)`,
      )
      .bind(plan.level, plan.raised ? 1 : 0, dayKey(now), space.id, card.id),
  ])
  return inserted.meta.changes > 0 ? card : null
}

// 오늘 카드가 아직 없으면 그날 첫 카드를 도착시킨다
export async function ensureTodayCard(db, space, now) {
  return arriveServiceCard(db, space, now, { mode: 'daily' })
}

// 하루 정보: 오늘 몇 장째인지, 다음 카드를 열 수 있는지
export async function dayInfo(db, space, latest, now) {
  const count = await countToday(db, space.id, now)
  const latestStatus = latest ? cardStatus(latest, now) : null
  return {
    count,
    limit: space.daily_limit,
    limitNext: space.daily_limit_next ?? null,
    nextResetAt: nextReset(now),
    canOpenNext: Boolean(latest) && latestStatus !== 'open' && count < space.daily_limit,
  }
}

// 지금 카드가 아닌데 아직 답할 수 있는 카드 (예: 어젯밤에 연 카드가 오늘 새벽 첫 카드 뒤에 남은 경우)
export async function pendingCards(db, spaceId, exceptId, memberId, now) {
  const { results } = await db
    .prepare(
      `SELECT c.*, a.id AS my_answer FROM cards c
       LEFT JOIN answers a ON a.card_id = c.id AND a.member_id = ?
       WHERE c.space_id = ? AND c.id <> ? AND c.both_answered_at IS NULL AND c.closes_at > ?
       ORDER BY c.arrived_at DESC`,
    )
    .bind(memberId, spaceId, exceptId ?? '', now)
    .all()
  return results.map((c) => ({
    id: c.id,
    text: cardQuestion(c)?.text ?? '',
    closesAt: c.closes_at,
    answeredByMe: Boolean(c.my_answer),
  }))
}

// 개발·테스트 전용: 규칙 없이 지금 단계에서 바로 한 장 도착시킨다 (/api/dev/next-card)
export async function createServiceCard(db, space, now, { type = 'all' } = {}) {
  const q = pickQuestion(space, { level: space.current_level, usedIds: await usedQuestionIds(db, space.id), type })
  if (!q) return null
  const card = {
    id: crypto.randomUUID(),
    space_id: space.id,
    kind: 'service',
    question_id: q.id,
    level: q.level,
    category: q.category,
    arrived_at: now,
    closes_at: now + ANSWER_WINDOW,
  }
  await db
    .prepare(
      `INSERT INTO cards (id, space_id, kind, question_id, level, category, arrived_at, closes_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(card.id, card.space_id, card.kind, card.question_id, card.level, card.category, card.arrived_at, card.closes_at)
    .run()
  return { ...card, both_answered_at: null }
}

function answerView(row) {
  if (!row) return null
  return {
    choiceId: row.choice_id,
    text: row.text,
    otherText: row.other_text,
    note: row.note,
    submittedAt: row.submitted_at,
  }
}

// 한 사람(member) 입장에서 본 카드.
// ★ 공개 조건은 여기 한 곳에서만 판단한다:
//   상대의 답 내용은 "두 사람 모두 제출(both_answered_at)" + "내가 열어보기를 누름(opened_at)"일 때만 응답에 넣는다.
//   그 전에는 상대가 제출했는지 여부(true/false)만 보낸다.
export async function cardViewFor(db, card, member, now) {
  const [{ results: answers }, partner, depth] = await Promise.all([
    db.prepare('SELECT * FROM answers WHERE card_id = ?').bind(card.id).all(),
    db.prepare('SELECT id, nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
    // 내 깊이 선택만. 상대의 선택은 보여 주지 않는다
    db.prepare('SELECT choice FROM depth_votes WHERE card_id = ? AND member_id = ?').bind(card.id, member.id).first(),
  ])
  const mine = answers.find((a) => a.member_id === member.id) ?? null
  const theirs = answers.find((a) => a.member_id !== member.id) ?? null
  const canSeeTheirs = Boolean(card.both_answered_at && mine?.opened_at)
  const q = cardQuestion(card)

  return {
    card: {
      id: card.id,
      kind: card.kind,
      level: card.level,
      category: card.category,
      arrivedAt: card.arrived_at,
      closesAt: card.closes_at,
      status: cardStatus(card, now),
      question: card.kind === 'heart' ? q : publicQuestion(q),
    },
    me: {
      nickname: member.nickname,
      answer: answerView(mine),
      opened: Boolean(mine?.opened_at),
      depth: depth?.choice ?? null,
    },
    partner: {
      joined: Boolean(partner),
      nickname: partner?.nickname ?? null,
      submitted: Boolean(theirs),
      answer: canSeeTheirs ? answerView(theirs) : null,
    },
  }
}
