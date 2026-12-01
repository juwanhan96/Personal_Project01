import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { hashToken, newInviteCode, newToken, requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'

const RELATIONS = ['couple', 'married', 'parent_child']
const NICKNAME_MAX = 12

const spaces = new Hono()

function cleanNickname(v) {
  return typeof v === 'string' ? v.trim().slice(0, NICKNAME_MAX) : ''
}

export function spaceView(space) {
  return {
    id: space.id,
    relation: space.relation,
    inviteCode: space.invite_code,
    options: {
      faith: space.faith,
      wedding: space.wedding === 1,
      kids: space.kids === 1,
      diffChurch: space.diff_church === 1,
    },
    dailyLimit: space.daily_limit,
    currentLevel: space.current_level,
  }
}

async function addMember(db, spaceId, nickname, now) {
  const token = newToken()
  const member = { id: crypto.randomUUID(), space_id: spaceId, nickname }
  await db
    .prepare('INSERT INTO members (id, space_id, nickname, token_hash, joined_at) VALUES (?, ?, ?, ?, ?)')
    .bind(member.id, spaceId, nickname, await hashToken(token), now)
    .run()
  return { token, member }
}

// 공간 만들기: 닉네임 + 관계 유형. 응답의 token을 기기에 저장해 이후 요청 헤더에 넣는다.
export async function createSpace(c, { nickname, relation }) {
  const db = c.env.DB
  const now = getNow(c)
  // 초대 코드가 겹치면 다시 뽑는다
  for (let i = 0; i < 5; i++) {
    const space = { id: crypto.randomUUID(), invite_code: newInviteCode() }
    try {
      await db
        .prepare('INSERT INTO spaces (id, relation, invite_code, created_at) VALUES (?, ?, ?, ?)')
        .bind(space.id, relation, space.invite_code, now)
        .run()
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) continue
      throw e
    }
    const { token, member } = await addMember(db, space.id, nickname, now)
    const row = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(space.id).first()
    return { token, member: { id: member.id, nickname }, space: spaceView(row) }
  }
  throw new Error('초대 코드를 만들지 못했어요')
}

export async function joinSpace(c, { inviteCode, nickname }) {
  const db = c.env.DB
  const space = await db.prepare('SELECT * FROM spaces WHERE invite_code = ?').bind(inviteCode).first()
  if (!space) return { error: [404, 'INVITE_NOT_FOUND', '초대 코드를 다시 확인해 주세요.'] }
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE space_id = ?').bind(space.id).first()
  if (n >= 2) return { error: [409, 'SPACE_FULL', '이미 두 사람이 함께하고 있는 공간이에요.'] }
  const { token, member } = await addMember(db, space.id, nickname, getNow(c))
  return { token, member: { id: member.id, nickname }, space: spaceView(space) }
}

spaces.post('/', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  if (!RELATIONS.includes(body.relation)) return fail(c, 400, 'INVALID_RELATION', '관계를 골라 주세요.')
  return c.json(await createSpace(c, { nickname, relation: body.relation }), 201)
})

spaces.post('/join', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  const result = await joinSpace(c, { inviteCode, nickname })
  if (result.error) return fail(c, ...result.error)
  return c.json(result, 201)
})

spaces.get('/me', requireMember, async (c) => {
  const member = c.get('member')
  const [space, partner] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first(),
    c.env.DB.prepare('SELECT nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
  ])
  return c.json({
    member: { id: member.id, nickname: member.nickname },
    partner: partner ? { nickname: partner.nickname } : null,
    space: spaceView(space),
  })
})

export default spaces
