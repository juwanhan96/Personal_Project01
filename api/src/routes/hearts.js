import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { myPendingNote } from '../lib/cards.js'

// 속마음: "다음 대화에 남기기" (카드 규칙 6)
// - 질문이든 주제든 자유롭게. 한 사람당 아직 열리지 않은 것은 하나까지
// - 카드로 열리기 전까지 쓴 사람만 고치거나 지울 수 있다. 열리면 두 사람에게 공개
// - 다음 카드가 올 때 먼저 남긴 것부터 속마음 카드가 된다(lib/cards.js arriveCard)
export const NOTE_MAX = 200

const hearts = new Hono()
hearts.use('*', requireMember)

function cleanText(v) {
  return typeof v === 'string' ? v.trim() : ''
}

function checkText(c, text) {
  if (!text) return fail(c, 400, 'INVALID_NOTE', '남기고 싶은 이야기를 적어 주세요.')
  if (text.length > NOTE_MAX) return fail(c, 400, 'INVALID_NOTE', `${NOTE_MAX}자까지 남길 수 있어요.`)
  return null
}

hearts.post('/', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const text = cleanText((await readJson(c)).text)
  const bad = checkText(c, text)
  if (bad) return bad
  if (await myPendingNote(db, member)) {
    return fail(c, 409, 'NOTE_EXISTS', '이미 남긴 이야기가 있어요. 고치거나 지울 수 있어요.')
  }
  const now = getNow(c)
  await db
    .prepare('INSERT INTO heart_notes (id, space_id, author_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), member.space_id, member.id, text, now, now)
    .run()
  return c.json({ myNote: await myPendingNote(db, member) }, 201)
})

// 고치기·지우기는 "내가 쓴 것 + 아직 카드로 열리지 않은 것"만. 조건을 SQL 문 안에서 검사해
// 카드가 열리는 순간과 겹쳐도 열린 뒤의 글이 바뀌지 않게 한다.
async function notFoundOrUsed(c, id) {
  const note = await c.env.DB.prepare('SELECT author_id, used_card_id FROM heart_notes WHERE id = ? AND space_id = ?')
    .bind(id, c.get('member').space_id)
    .first()
  if (!note || note.author_id !== c.get('member').id) return fail(c, 404, 'NOTE_NOT_FOUND', '남긴 이야기를 찾을 수 없어요.')
  return fail(c, 409, 'NOTE_USED', '이미 카드로 열린 이야기는 고치거나 지울 수 없어요.')
}

hearts.patch('/:id', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const text = cleanText((await readJson(c)).text)
  const bad = checkText(c, text)
  if (bad) return bad
  const r = await db
    .prepare('UPDATE heart_notes SET text = ?, updated_at = ? WHERE id = ? AND author_id = ? AND used_card_id IS NULL')
    .bind(text, getNow(c), c.req.param('id'), member.id)
    .run()
  if (r.meta.changes === 0) return notFoundOrUsed(c, c.req.param('id'))
  return c.json({ myNote: await myPendingNote(db, member) })
})

hearts.delete('/:id', async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const r = await db
    .prepare('DELETE FROM heart_notes WHERE id = ? AND author_id = ? AND used_card_id IS NULL')
    .bind(c.req.param('id'), member.id)
    .run()
  if (r.meta.changes === 0) return notFoundOrUsed(c, c.req.param('id'))
  return c.json({ myNote: null })
})

export default hearts
