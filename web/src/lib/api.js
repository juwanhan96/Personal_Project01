import { devTimeOffset } from './devtools.js'

// API 주소는 환경 변수로 분리한다(나중에 Capacitor 앱에서도 같은 코드를 쓰기 위해).
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

// 화면에서 쓰는 "지금". 개발 모드에서 시각 이동을 했으면 그만큼 더한다.
export function appNow() {
  return Date.now() + devTimeOffset()
}

function devHeaders() {
  if (!import.meta.env.DEV) return {}
  const offset = devTimeOffset()
  return offset ? { 'X-Debug-Now': String(Date.now() + offset) } : {}
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

// 로그인 상태는 쿠키가 아닌 토큰(Authorization 헤더)으로 보낸다.
export async function apiFetch(path, { token, method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...devHeaders(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'UNKNOWN', data.message ?? `요청 실패 (${res.status})`)
  return data
}
