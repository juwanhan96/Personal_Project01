import { Hono } from 'hono'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { DAY } from '../lib/schedule.js'
import { cardQuestion, cardStatus, getCardInSpace } from '../lib/cards.js'
import { publicQuestion } from '../lib/questions.js'
import { purgeAtFor, storyCount } from '../lib/records.js'
import { fail } from '../lib/http.js'
import { accountView } from './account.js'

// 답변 기록: 지난 카드 목록 (CLAUDE.md '답변 기록')
// - 한 명이라도 답하지 않은 카드: 내 답만
// - 둘 다 답한 카드: 서로의 답 전부. 단 카드 화면과 같은 공개 규칙(둘 다 제출 + 내가 열어보기)을 서버에서 지킨다.
//   아직 열어보지 않았으면 canOpen만 알려 주고, 화면이 POST /api/cards/:id/open 을 부른다.
// - 30일이 지난 답은 직접 쓴 글을 보내지 않는다(Cron이 아직 돌기 전이어도). 고른 보기와 질문은 남는다.
// - 답하지 않고 닫힌 보너스 카드는 보여 주지 않는다(조용히 사라짐).
const records = new Hono()
records.use('*', requireMember)

function answerOut(row, purged) {
  if (!row) return null
  return {
    choiceId: row.choice_id,
    text: purged ? null : row.text,
    otherText: purged ? null : row.other_text,
    note: purged ? null : row.note,
    submittedAt: row.submitted_at,
  }
}

records.get('/', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const [{ results: cards }, { results: answers }, partner, notes, saved] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM cards WHERE space_id = ? AND arrived_at <= ?
           AND NOT (is_bonus = 1 AND both_answered_at IS NULL AND closes_at <= ?)
         ORDER BY arrived_at DESC`,
      )
      .bind(member.space_id, now, now)
      .all(),
    db
      .prepare('SELECT a.* FROM answers a JOIN cards c ON c.id = a.card_id WHERE c.space_id = ?')
      .bind(member.space_id)
      .all(),
    db.prepare('SELECT id, nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
    db.prepare('SELECT id, author_id FROM heart_notes WHERE space_id = ?').bind(member.space_id).all(),
    db
      .prepare('SELECT s.card_id, s.member_id FROM saved_cards s JOIN cards c ON c.id = s.card_id WHERE c.space_id = ?')
      .bind(member.space_id)
      .all(),
  ])
  // 로그인해서 저장한 카드: 누구든 저장했으면 30일 삭제에서 빠진다(서로 공개된 상대의 답도 함께 보관)
  const savedBy = new Map()
  for (const s of saved.results) {
    if (!savedBy.has(s.card_id)) savedBy.set(s.card_id, new Set())
    savedBy.get(s.card_id).add(s.member_id)
  }
  const byCard = new Map()
  for (const a of answers) {
    if (!byCard.has(a.card_id)) byCard.set(a.card_id, [])
    byCard.get(a.card_id).push(a)
  }
  const noteAuthor = new Map(notes.results.map((n) => [n.id, n.author_id]))

  const items = cards.map((card) => {
    const list = byCard.get(card.id) ?? []
    const mine = list.find((a) => a.member_id === member.id) ?? null
    const theirs = list.find((a) => a.member_id !== member.id) ?? null
    const keep = savedBy.has(card.id)
    const purgeAt = keep ? null : purgeAtFor(card)
    const purged = !keep && now >= purgeAt
    const both = Boolean(card.both_answered_at)
    // ★ 공개 규칙(카드 화면 cardViewFor와 같음)
    const canSeeTheirs = both && Boolean(mine?.opened_at)
    let question = cardQuestion(card)
    if (card.kind === 'heart') {
      const author = noteAuthor.get(card.heart_note_id)
      question = {
        ...question,
        author: !author ? null : author === member.id ? 'me' : 'partner',
        authorName: !author ? null : author === member.id ? member.nickname : partner?.nickname ?? null,
      }
    } else {
      question = publicQuestion(question)
    }
    return {
      id: card.id,
      kind: card.kind,
      category: card.category,
      level: card.level,
      bonus: card.is_bonus === 1,
      question,
      arrivedAt: card.arrived_at,
      status: cardStatus(card, now),
      purgeAt,
      purged,
      // 삭제 하루 전(D-1) 카드에만 경고. 다른 날짜에는 카드별 경고를 띄우지 않는다
      dMinus1: !keep && !purged && now >= purgeAt - DAY,
      saved: Boolean(savedBy.get(card.id)?.has(member.id)), // 내가 내 계정에 저장했는지
      me: { answer: answerOut(mine, purged), opened: Boolean(mine?.opened_at) },
      partner: {
        submitted: Boolean(theirs),
        answer: canSeeTheirs ? answerOut(theirs, purged) : null,
        canOpen: both && !mine?.opened_at,
      },
    }
  })

  return c.json({
    storyCount: await storyCount(db, member.space_id),
    partnerName: partner?.nickname ?? null,
    account: await accountView(db, member),
    items,
  })
})

// [내 계정에 저장하기]: 로그인(계정 연결)한 사람만. 저장한 카드는 30일 삭제에서 빠진다
records.post('/:cardId/save', async (c) => {
  const member = c.get('member')
  if (!member.user_id) return fail(c, 403, 'LOGIN_REQUIRED', '저장하려면 먼저 로그인해 주세요.')
  const card = await getCardInSpace(c.env.DB, c.req.param('cardId'), member.space_id)
  if (!card) return fail(c, 404, 'CARD_NOT_FOUND', '카드를 찾을 수 없어요.')
  await c.env.DB.prepare('INSERT OR IGNORE INTO saved_cards (member_id, card_id, saved_at) VALUES (?, ?, ?)')
    .bind(member.id, card.id, getNow(c))
    .run()
  return c.json({ saved: true })
})

records.delete('/:cardId/save', async (c) => {
  await c.env.DB.prepare('DELETE FROM saved_cards WHERE member_id = ? AND card_id = ?').bind(c.get('member').id, c.req.param('cardId')).run()
  return c.json({ saved: false })
})

export default records
