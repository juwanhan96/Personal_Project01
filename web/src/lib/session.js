// 이 기기의 참여 토큰. 서버가 발급하고 기기(localStorage)에만 둔다.
const KEY = 'uri-token-v1'

export function getToken() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    localStorage.setItem(KEY, token)
  } catch {
    // 저장할 수 없는 환경(사생활 보호 모드 등)이면 이번 방문 동안만 유지된다
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // 무시
  }
}
