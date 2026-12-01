import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { cardViewFor, createServiceCard } from '../lib/cards.js'
import { createSpace, joinSpace } from './spaces.js'
import { purgeOldAnswers } from '../lib/records.js'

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

export default dev
