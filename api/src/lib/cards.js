import { ANSWER_WINDOW } from './time.js'
import { getQuestion, pickQuestion, publicQuestion } from './questions.js'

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

// 서비스 카드 한 장을 도착시킨다. (도착 시각·하루 N장·단계 규칙은 8단계에서)
export async function createServiceCard(db, space, now, { type = 'all' } = {}) {
  const { results } = await db
    .prepare('SELECT question_id FROM cards WHERE space_id = ? AND question_id IS NOT NULL ORDER BY arrived_at DESC')
    .bind(space.id)
    .all()
  const q = pickQuestion(space, { level: space.current_level, usedIds: results.map((r) => r.question_id), type })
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
  const [{ results: answers }, partner] = await Promise.all([
    db.prepare('SELECT * FROM answers WHERE card_id = ?').bind(card.id).all(),
    db.prepare('SELECT id, nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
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
    },
    partner: {
      joined: Boolean(partner),
      nickname: partner?.nickname ?? null,
      submitted: Boolean(theirs),
      answer: canSeeTheirs ? answerView(theirs) : null,
    },
  }
}
