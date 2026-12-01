// 간편 로그인 (12단계). 화면은 API 주소로 '이동'만 하고, 결과는 /?account=… 로 돌아온다.
import { apiFetch } from './api'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''
const PENDING_SAVE_KEY = 'uri-pending-save-v1' // 로그인하러 가기 전에 누른 [내 계정에 저장하기] 카드

let providersCache = null
export async function loadProviders() {
  if (!providersCache) {
    providersCache = apiFetch('/api/account/providers')
      .then((d) => d.providers ?? [])
      .catch(() => [])
  }
  return providersCache
}

// 지금 기기를 계정에 연결: 일회용 표를 받아 로그인 시작 주소로 이동
export async function startLink(token, provider, pendingSaveCardId) {
  if (pendingSaveCardId) {
    try {
      localStorage.setItem(PENDING_SAVE_KEY, pendingSaveCardId)
    } catch {
      // 무시
    }
  }
  const { url } = await apiFetch('/api/account/ticket', { method: 'POST', token, body: { provider } })
  window.location.assign(url)
}

// 다른 기기에서 불러오기: 바로 로그인 시작 주소로 이동
export function startRestore(provider) {
  window.location.assign(`${BASE_URL}/api/account/start?provider=${provider}`)
}

export function takePendingSave() {
  try {
    const id = localStorage.getItem(PENDING_SAVE_KEY)
    localStorage.removeItem(PENDING_SAVE_KEY)
    return id
  } catch {
    return null
  }
}

// 돌아온 주소(/?account=…&code=…)를 읽고 주소창에서는 지운다
export function takeAccountResult() {
  const params = new URLSearchParams(window.location.search)
  const result = params.get('account')
  if (!result) return null
  const code = params.get('code')
  params.delete('account')
  params.delete('code')
  const rest = params.toString()
  window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''))
  return { result, code }
}
