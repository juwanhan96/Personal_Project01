import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { cardViewFor, createServiceCard } from '../lib/cards.js'
import { createSpace, joinSpace } from './spaces.js'
import { purgeOldAnswers } from '../lib/records.js'
import { completeHandoff } from './account.js'

// 개발·테스트 전용. DEV_TOOLS=1(로컬 .dev.vars)일 때만 열린다. 배포 환경에서는 404.
const dev = new Hono()

dev.use('*', async (c, next) => {
  if (c.env.DEV_TOOLS !== '1') return fail(c, 404, 'NOT_FOUND', '없는 주소예요.')
  await next()
})

// 두 사람이 들어온 테스트 공간을 한 번에 만든다. 화면의 '나 / 상대' 전환에 쓴다.
dev.post('/test-space', async (c) => {
  const body = await readJson(c)
  const relation = ['couple', 'married', 'parent_child'].includes(body.relation) ? body.relation : 'couple'
  const me = await createSpace(c, { nickname: '나', relation })
  const partner = await joinSpace(c, { inviteCode: me.space.inviteCode, nickname: '상대' })
  return c.json({ space: me.space, tokens: { me: me.token, partner: partner.token } }, 201)
})

// 단계 바꾸기
dev.post('/level', requireMember, async (c) => {
  const { level } = await readJson(c)
  if (![1, 2, 3].includes(level)) return fail(c, 400, 'INVALID_LEVEL', '단계는 1~3이에요.')
  await c.env.DB.prepare('UPDATE spaces SET current_level = ? WHERE id = ?').bind(level, c.get('member').space_id).run()
  return c.json({ ok: true, level })
})

// 하루 카드 수를 지금 바로 바꾼다(실제 옵션은 다음 날부터). 우편함 '오늘은 여기까지' 상태 확인용
dev.post('/daily-limit', requireMember, async (c) => {
  const { limit } = await readJson(c)
  if (!Number.isInteger(limit) || limit < 1 || limit > 5) return fail(c, 400, 'INVALID_LIMIT', '1~5장이에요.')
  await c.env.DB.prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = NULL, daily_limit_next_from = NULL WHERE id = ?')
    .bind(limit, c.get('member').space_id)
    .run()
  return c.json({ ok: true, limit })
})

// 새 카드를 바로 도착시킨다(형식 지정 가능: all / text / choice)
dev.post('/next-card', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const { type = 'all' } = await readJson(c)
  const space = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first()
  const now = getNow(c)
  const card = await createServiceCard(db, space, now, { type })
  if (!card) return fail(c, 404, 'NO_QUESTION', '조건에 맞는 질문이 없어요.')
  return c.json(await cardViewFor(db, card, member, now), 201)
})

// 매일 정리 작업(Cron)을 지금 실행한다. X-Debug-Now로 바꾼 시각 기준 → 30일 삭제를 기다리지 않고 확인
dev.post('/purge', async (c) => c.json(await purgeOldAnswers(c.env.DB, getNow(c))))

// 가짜 로그인: 카카오·구글을 거치지 않고 '로그인이 끝난 뒤'의 처리(계정 연결·다른 기기 불러오기)를 시험한다.
// body: { h?: 연결용 일회용 표(없으면 불러오기), provider, accountId(제공자 회원번호), name }
dev.post('/fake-login', async (c) => {
  const db = c.env.DB
  const { h, provider = 'kakao', accountId = '1', name = '테스트' } = await readJson(c)
  const iso = new Date().toISOString()
  let userId = (await db.prepare('SELECT userId FROM account WHERE providerId = ? AND accountId = ?').bind(provider, String(accountId)).first())?.userId
  if (!userId) {
    userId = crypto.randomUUID()
    await db.batch([
      db.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)')
        .bind(userId, name, `${provider}-${accountId}@users.sai.invalid`, iso, iso),
      db.prepare('INSERT INTO account (id, accountId, providerId, userId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), String(accountId), provider, userId, iso, iso),
    ])
  }
  let handoff = h
  if (!handoff) {
    handoff = crypto.randomUUID()
    await db.prepare('INSERT INTO auth_handoffs (id, kind, created_at) VALUES (?, ?, ?)').bind(handoff, 'restore', getNow(c)).run()
  }
  return c.json({ location: await completeHandoff(c, handoff, userId) })
})

export default dev
