import { ANSWER_WINDOW } from './time.js'
import { getQuestion, pickQuestion, publicQuestion } from './questions.js'
import { BONUS_PER_DAY, DAY, dayKey, dayStart, nextReset, planLevel } from './schedule.js'

// 상대가 아직 들어오지 않은 동안의 마감 시각 = '멈춤'(카드 규칙 9).
// 상대가 들어오는 순간 그 시각을 도착 시각으로 바꾸고 24시간이 시작된다(startPausedCards).
export const PAUSED_UNTIL = 8_640_000_000_000_000 // 자바스크립트 Date의 최댓값

export function isPaused(card) {
  return card.closes_at >= PAUSED_UNTIL
}

async function memberCount(db, spaceId) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM members WHERE space_id = ?').bind(spaceId).first()).n
}

// 상대가 들어온 순간: 멈춰 있던 카드의 도착 시각을 지금으로, 마감을 24시간 뒤로
export async function startPausedCards(db, spaceId, now) {
  await db
    .prepare('UPDATE cards SET arrived_at = ?, closes_at = ? WHERE space_id = ? AND closes_at >= ?')
    .bind(now, now + ANSWER_WINDOW, spaceId, PAUSED_UNTIL)
    .run()
}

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

// 지금 카드 = 지금 시각까지 도착한 카드 중 가장 최근 것.
// (개발용 시각 이동으로 앞날에 만든 카드가 있어도 '지금' 이후 카드는 보지 않는다)
export async function getLatestCard(db, spaceId, now) {
  return db
    .prepare('SELECT * FROM cards WHERE space_id = ? AND arrived_at <= ? ORDER BY arrived_at DESC LIMIT 1')
    .bind(spaceId, now)
    .first()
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

// 하루 카드 수 변경은 다음 날부터. DB 값을 그 자리에서 바꾸지 않고 '그 시각'에 맞는 값을 계산한다.
// (시각 이동으로 앞날에 갔다가 되돌아와도 옛 값이 그대로 보이도록)
export function withDailyLimit(space, now) {
  const nextOn = space.daily_limit_next && space.daily_limit_next_from && space.daily_limit_next_from <= dayKey(now)
  return nextOn
    ? { ...space, daily_limit: space.daily_limit_next, daily_limit_next: null, daily_limit_next_from: null }
    : space
}

// 오늘 도착한 카드 수: 오늘 새벽 4시 ~ 내일 새벽 4시 전.
// 끝을 막지 않으면 시각 이동으로 앞날에 생긴 카드까지 '오늘'로 세어 4/3 같은 숫자가 나온다.
export async function countToday(db, spaceId, now) {
  const start = dayStart(now)
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ? AND is_bonus = 0')
    .bind(spaceId, start, start + DAY)
    .first()
  return row.n
}

// 오늘 받은 보너스 카드 수 (하루 N장과 따로 센다)
export async function countBonusToday(db, spaceId, now) {
  const start = dayStart(now)
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ? AND is_bonus = 1')
    .bind(spaceId, start, start + DAY)
    .first()
  return row.n
}

// 다음 카드 도착 (카드 규칙 1·4·5·6)
// mode 'daily': 그날 첫 카드. 초기화 시각(새벽 4시)에 도착한 것으로 기록한다. 오늘 카드가 하나도 없을 때만.
// mode 'next' : [다음 카드 열기]. afterArrivedAt 뒤로 새 카드가 없고, 오늘 카드 수가 하루 N장보다 적을 때만.
// 두 사람이 동시에 눌러도 한 장만 생기도록 조건을 INSERT 문 안에서 검사한다. 이미 생겼으면 null.
// 아직 열리지 않은 속마음(heart_notes)이 있으면 먼저 남긴 것부터 속마음 카드로, 없으면 서비스 질문 카드로.
// mode 'bonus': [조금 더 이야기 나눠 볼까요?]. 오늘 카드를 다 쓴 뒤 하루 BONUS_PER_DAY장까지(카드 규칙 11).
//              서비스 질문만, 마감은 다음 새벽 4시, 하루 N장·단계 계산에 넣지 않는다.
export async function arriveCard(db, space, now, { mode, afterArrivedAt = 0, openedBy = null }) {
  const start = dayStart(now)
  const arrivedAt = mode === 'daily' ? Math.max(start, space.created_at) : now
  // 상대가 아직 없으면 24시간을 멈춰 둔다(만든 사람은 미리 답할 수 있음)
  const alone = (await memberCount(db, space.id)) < 2
  if (mode === 'bonus') {
    const where = `NOT EXISTS (SELECT 1 FROM cards WHERE space_id = ? AND arrived_at > ? AND arrived_at <= ?)
      AND (SELECT COUNT(*) FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ? AND is_bonus = 0) >= ?
      AND (SELECT COUNT(*) FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ? AND is_bonus = 1) < ?`
    const params = [space.id, afterArrivedAt, now, space.id, start, start + DAY, space.daily_limit, space.id, start, start + DAY, BONUS_PER_DAY]
    // 답하지 않아도 불이익 없음: 다음 날 새벽 4시에 조용히 닫히고(사라지고) 단계도 바꾸지 않는다
    return arriveServiceCard(db, space, now, { arrivedAt, closesAt: nextReset(now), openedBy, where, params, bonus: true })
  }
  const closesAt = alone ? PAUSED_UNTIL : arrivedAt + ANSWER_WINDOW
  const [where, params] =
    mode === 'daily'
      ? [
          'NOT EXISTS (SELECT 1 FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ?)',
          [space.id, start, start + DAY],
        ]
      : [
          `NOT EXISTS (SELECT 1 FROM cards WHERE space_id = ? AND arrived_at > ? AND arrived_at <= ?)
           AND (SELECT COUNT(*) FROM cards WHERE space_id = ? AND arrived_at >= ? AND arrived_at < ? AND is_bonus = 0) < ?`,
          [space.id, afterArrivedAt, now, space.id, start, start + DAY, space.daily_limit],
        ]

  const note = await db
    .prepare('SELECT * FROM heart_notes WHERE space_id = ? AND used_card_id IS NULL ORDER BY created_at ASC, rowid ASC LIMIT 1')
    .bind(space.id)
    .first()
  if (note) return arriveHeartCard(db, space, note, { arrivedAt, closesAt, openedBy, where, params })
  return arriveServiceCard(db, space, now, { arrivedAt, closesAt, openedBy, where, params })
}

// 속마음 카드: 단계로 보지 않는다(level NULL, 공간의 현재 단계도 바꾸지 않음). 하루 N장에는 포함.
// 남긴 글은 카드가 열리는 순간의 문구로 고정하고(heart_text), 그 뒤로는 고치거나 지울 수 없다(used_card_id).
async function arriveHeartCard(db, space, note, { arrivedAt, closesAt, openedBy, where, params }) {
  const id = crypto.randomUUID()
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO cards (id, space_id, kind, heart_note_id, heart_text, level, category, is_mixed, arrived_at, closes_at, opened_by)
         SELECT ?, ?, 'heart', ?, (SELECT text FROM heart_notes WHERE id = ?), NULL, 'heart', 0, ?, ?, ?
         WHERE ${where} AND EXISTS (SELECT 1 FROM heart_notes WHERE id = ? AND used_card_id IS NULL)`,
      )
      .bind(id, space.id, note.id, note.id, arrivedAt, closesAt, openedBy, ...params, note.id),
    db
      .prepare('UPDATE heart_notes SET used_card_id = ? WHERE id = ? AND used_card_id IS NULL AND EXISTS (SELECT 1 FROM cards WHERE id = ?)')
      .bind(id, note.id, id),
  ])
  return inserted.meta.changes > 0 ? db.prepare('SELECT * FROM cards WHERE id = ?').bind(id).first() : null
}

// 직전 서비스 카드 이후, 사람마다 가장 마지막에 고른 깊이(속마음 카드에서 고른 것도 포함).
// 속마음 카드는 단계로 세지 않지만, 그 뒤에 고른 깊이는 다음 서비스 카드에 적용한다.
async function latestDepthVotes(db, spaceId, sinceArrivedAt, now) {
  const { results } = await db
    .prepare(
      `SELECT dv.member_id, dv.choice FROM depth_votes dv JOIN cards c ON c.id = dv.card_id
       WHERE c.space_id = ? AND c.arrived_at >= ? AND c.arrived_at <= ?
       ORDER BY c.arrived_at DESC, dv.created_at DESC`,
    )
    .bind(spaceId, sinceArrivedAt, now)
    .all()
  const seen = new Map()
  for (const r of results) if (!seen.has(r.member_id)) seen.set(r.member_id, r)
  return [...seen.values()]
}

async function arriveServiceCard(db, space, now, { arrivedAt, closesAt, openedBy, where, params, bonus = false }) {
  // 단계 계산의 기준은 직전 '정규' 서비스 카드(보너스 카드는 단계로 세지 않는다)
  const prev = await db
    .prepare("SELECT * FROM cards WHERE space_id = ? AND kind = 'service' AND is_bonus = 0 AND arrived_at <= ? ORDER BY arrived_at DESC LIMIT 1")
    .bind(space.id, now)
    .first()
  let plan
  if (bonus) {
    // 보너스: 지금 단계 그대로, 하위 단계 섞기만(직전 서비스 카드가 섞인 카드였으면 섞지 않음)
    const prevAny = await db
      .prepare("SELECT * FROM cards WHERE space_id = ? AND kind = 'service' AND arrived_at <= ? ORDER BY arrived_at DESC LIMIT 1")
      .bind(space.id, now)
      .first()
    plan = { ...planLevel({ space, prev: prevAny, prevStatus: null, votes: [], now }), raised: false }
  } else {
    const votes = prev ? await latestDepthVotes(db, space.id, prev.arrived_at, now) : []
    plan = planLevel({ space, prev, prevStatus: prev ? cardStatus(prev, now) : null, votes, now })
  }

  const usedIds = await usedQuestionIds(db, space.id)
  let q = pickQuestion(space, { level: plan.cardLevel, usedIds })
  let mixed = plan.mixed
  if (!q && plan.cardLevel !== plan.level) {
    q = pickQuestion(space, { level: plan.level, usedIds })
    mixed = false
  }
  if (!q) return null

  const card = {
    id: crypto.randomUUID(),
    space_id: space.id,
    kind: 'service',
    question_id: q.id,
    level: q.level,
    category: q.category,
    is_mixed: mixed ? 1 : 0,
    arrived_at: arrivedAt,
    closes_at: closesAt,
    both_answered_at: null,
    opened_by: openedBy,
    is_bonus: bonus ? 1 : 0,
  }
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO cards (id, space_id, kind, question_id, level, category, is_mixed, arrived_at, closes_at, opened_by, is_bonus)
         SELECT ?, ?, 'service', ?, ?, ?, ?, ?, ?, ?, ? WHERE ${where}`,
      )
      .bind(card.id, space.id, card.question_id, card.level, card.category, card.is_mixed, card.arrived_at, card.closes_at, openedBy, bonus ? 1 : 0, ...params),
    // 카드가 실제로 들어갔을 때만 공간의 현재 단계를 바꾼다
    db
      .prepare(
        `UPDATE spaces SET current_level = ?, level_raised_on = CASE WHEN ? = 1 THEN ? ELSE level_raised_on END
         WHERE id = ? AND EXISTS (SELECT 1 FROM cards WHERE id = ?)`,
      )
      .bind(bonus ? space.current_level : plan.level, plan.raised ? 1 : 0, dayKey(now), space.id, card.id),
  ])
  return inserted.meta.changes > 0 ? card : null
}

// 오늘 카드가 아직 없으면 그날 첫 카드를 도착시킨다.
// 상대가 들어오기 전에는 하루 초기화도 멈춘다: 첫 카드가 이미 있으면 날이 바뀌어도 새 카드를 만들지 않는다.
export async function ensureTodayCard(db, space, now) {
  if ((await memberCount(db, space.id)) < 2) {
    const any = await db.prepare('SELECT 1 FROM cards WHERE space_id = ? LIMIT 1').bind(space.id).first()
    if (any) return null
  }
  return arriveCard(db, space, now, { mode: 'daily' })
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
       WHERE c.space_id = ? AND c.id <> ? AND c.both_answered_at IS NULL AND c.closes_at > ? AND c.arrived_at <= ? AND c.is_bonus = 0
       ORDER BY c.arrived_at DESC`,
    )
    .bind(memberId, spaceId, exceptId ?? '', now, now)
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
  if (card.kind === 'heart') {
    // 속마음 카드: 누가 남긴 이야기인지 (카드가 열린 뒤에는 두 사람 모두에게 보인다)
    const note = card.heart_note_id
      ? await db.prepare('SELECT author_id FROM heart_notes WHERE id = ?').bind(card.heart_note_id).first()
      : null
    q.author = !note ? null : note.author_id === member.id ? 'me' : 'partner'
    q.authorName = q.author === 'partner' ? partner?.nickname ?? null : q.author === 'me' ? member.nickname : null
  }

  return {
    card: {
      id: card.id,
      kind: card.kind,
      level: card.level,
      category: card.category,
      arrivedAt: card.arrived_at,
      closesAt: card.closes_at,
      paused: isPaused(card), // 상대가 들어오기 전: 24시간이 아직 시작되지 않음
      bonus: card.is_bonus === 1, // 보너스 카드(하루 N장·단계에 넣지 않음)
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

// 이 카드 다음에 무슨 일이 있었는지 (두 사람 화면의 '다음 카드' 자리를 똑같이 그리기 위한 값)
// - waiting   : 이 카드를 아직 두 사람이 다 답하지 않았고 24시간도 안 지남
// - opened    : 이 카드 뒤에 새 카드가 있음 → 누가 열었는지(me / partner / auto=새벽 4시 자동 도착)와 지금 카드 id
// - done_today: 이 카드를 마쳤고 오늘 카드를 다 씀
// - can_open  : 이 카드를 마쳤고 다음 카드를 열 수 있음 (두 사람 모두 같은 버튼)
// 지금 시각 이후에 도착한 카드는 보지 않는다(개발용 시각 이동 대비).
export async function followFor(db, space, card, member, now) {
  const after = await db
    .prepare('SELECT id, opened_by FROM cards WHERE space_id = ? AND arrived_at > ? AND arrived_at <= ? ORDER BY arrived_at ASC LIMIT 1')
    .bind(space.id, card.arrived_at, now)
    .first()
  if (after) {
    const latest = await getLatestCard(db, space.id, now)
    const openedBy = after.opened_by == null ? 'auto' : after.opened_by === member.id ? 'me' : 'partner'
    return { state: 'opened', openedBy, cardId: latest.id }
  }
  if (cardStatus(card, now) === 'open') return { state: 'waiting' }
  const count = await countToday(db, space.id, now)
  // 날이 바뀌어 오늘 카드가 아직 없으면 열 수 있다(누르면 오늘 첫 카드가 온다)
  if (count < space.daily_limit) return { state: 'can_open' }
  // 오늘 카드를 다 씀: [조금 더 이야기 나눠 볼까요?]로 받을 수 있는 보너스 카드 수
  return { state: 'done_today', bonusLeft: Math.max(0, BONUS_PER_DAY - (await countBonusToday(db, space.id, now))) }
}

// 내가 남긴, 아직 카드로 열리지 않은 속마음 (한 사람당 하나)
export async function myPendingNote(db, member) {
  const n = await db
    .prepare('SELECT id, text, created_at, updated_at FROM heart_notes WHERE space_id = ? AND author_id = ? AND used_card_id IS NULL')
    .bind(member.space_id, member.id)
    .first()
  return n ? { id: n.id, text: n.text, createdAt: n.created_at, updatedAt: n.updated_at } : null
}
