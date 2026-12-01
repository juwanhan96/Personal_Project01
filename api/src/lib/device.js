import { hashToken } from './auth.js'

// 여러 사이 (16단계). 사이마다 사람(members)과 토큰이 따로다. 서버는 '기기'를 따로 알지 못하므로,
// 기기가 가진 토큰 목록(deviceTokens)을 요청에 함께 보내면 그 토큰들로 이 기기의 사이를 확인한다.
// 토큰 원문은 주소창에 싣지 않고 요청 본문으로만 받는다.

export const SPACE_LIMIT = 5 // 한 사람(기기·계정)당 최대 사이 수
const MAX_TOKENS = 10 // 한 번에 받는 토큰 수 상한(잘못된 요청 대비)

export const LIMIT_MESSAGE = `사이는 한 사람당 ${SPACE_LIMIT}개까지 만들 수 있어요. 쓰지 않는 사이에서 나간 뒤 다시 시도해 주세요.`

export function readTokens(raw) {
  if (!Array.isArray(raw)) return []
  return raw.filter((t) => typeof t === 'string' && t.length > 0 && t.length < 200).slice(0, MAX_TOKENS)
}

// 토큰 하나 → 사람 (requireMember와 같은 조회)
export async function memberForToken(db, token) {
  const hash = await hashToken(token)
  return db
    .prepare(
      `SELECT id, space_id, nickname, user_id, alias FROM members
       WHERE token_hash = ? OR id = (SELECT member_id FROM member_tokens WHERE token_hash = ?)`,
    )
    .bind(hash, hash)
    .first()
}

// 토큰 목록 → 사람 목록(순서 유지, 없는 토큰은 null)
export async function membersForTokens(db, tokens) {
  return Promise.all(tokens.map((t) => memberForToken(db, t)))
}

// 이 기기(가 보낸 토큰들)와 그 기기가 로그인한 계정의 사이를 모두 센다.
// extraIds: 이번 요청으로 더해질 사람(돌아가기 대상 등). 이미 센 사람이면 늘지 않는다.
export async function deviceUsage(db, deviceMembers, extraIds = []) {
  const ids = new Set(deviceMembers.filter(Boolean).map((m) => m.id))
  const userIds = [...new Set(deviceMembers.filter((m) => m?.user_id).map((m) => m.user_id))]
  for (const uid of userIds) {
    const { results } = await db.prepare('SELECT id FROM members WHERE user_id = ?').bind(uid).all()
    for (const r of results) ids.add(r.id)
  }
  for (const id of extraIds) ids.add(id)
  return { count: ids.size, userId: userIds[0] ?? null }
}

// 계정 하나에 묶인 사이 수
export async function accountSpaceCount(db, userId) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM members WHERE user_id = ?').bind(userId).first()).n
}

// 사람을 계정에 묶을 수 있는지: 같은 사이의 상대가 같은 계정을 쓰면 안 되고, 계정의 사이는 최대 5개
export async function canLink(db, member, userId) {
  if (member.user_id) return member.user_id === userId ? 'already' : 'other_account'
  const clash = await db
    .prepare('SELECT 1 FROM members WHERE space_id = ? AND user_id = ? AND id <> ?')
    .bind(member.space_id, userId, member.id)
    .first()
  if (clash) return 'partner_account'
  if ((await accountSpaceCount(db, userId)) >= SPACE_LIMIT) return 'limit'
  return 'ok'
}
