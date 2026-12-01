import { fail } from './http.js'

// 로그인 상태는 쿠키가 아니라 토큰(Authorization: Bearer ...)으로 관리한다(Capacitor 대비).
// 토큰 원문은 기기(localStorage)에만 있고, 서버에는 SHA-256 값만 저장한다.

function base64url(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function newToken() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)))
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// 헷갈리는 글자(0/O, 1/I/L)를 뺀 6자리 초대 코드
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function newInviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}

function randomCode(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n))
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}
// 다시 초대 코드 8자리, 열쇠 코드 12자리 (처음 초대 코드 6자리와 길이로 구분한다)
export const REJOIN_LEN = 8
export const KEY_LEN = 12
export const newRejoinCode = () => randomCode(REJOIN_LEN)
export const newKeyCode = () => randomCode(KEY_LEN)

// 토큰으로 사람(member)을 찾아 c.get('member')에 넣는다.
export async function requireMember(c, next) {
  const match = (c.req.header('Authorization') ?? '').match(/^Bearer\s+(.+)$/)
  if (!match) return fail(c, 401, 'UNAUTHORIZED', '참여 정보가 없어요. 공간을 다시 만들거나 들어와 주세요.')
  // 처음 참여한 기기의 토큰(members.token_hash) 또는 로그인으로 다른 기기에 발급한 토큰(member_tokens)
  const hash = await hashToken(match[1])
  const member = await c.env.DB.prepare(
    `SELECT id, space_id, nickname, user_id, alias FROM members
     WHERE token_hash = ? OR id = (SELECT member_id FROM member_tokens WHERE token_hash = ?)`,
  )
    .bind(hash, hash)
    .first()
  if (!member) return fail(c, 401, 'UNAUTHORIZED', '참여 정보를 찾을 수 없어요.')
  c.set('member', member)
  c.set('tokenHash', hash) // 이 기기에서 나가기(로그아웃)할 때 이 토큰만 끊는다
  await next()
}
