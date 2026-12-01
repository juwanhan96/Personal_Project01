// 간편 로그인 (12단계). 화면은 API 주소로 '이동'만 하고, 결과는 /?account=… 로 돌아온다.
import { apiFetch } from './api'
import { getTokens } from './session'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''
const PENDING_SAVE_KEY = 'uri-pending-save-v1' // 로그인하러 가기 전에 누른 [내 계정에 저장하기] 카드
const LEAVE_AFTER_LINK_KEY = 'uri-leave-after-link-v1' // [카카오로 연결하고 나가기]: 연결하고 돌아오면 이 기기에서 나간다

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
export async function startLink(token, provider, pendingSaveCardId, { leaveAfter = false } = {}) {
  try {
    if (pendingSaveCardId) localStorage.setItem(PENDING_SAVE_KEY, pendingSaveCardId)
    if (leaveAfter) localStorage.setItem(LEAVE_AFTER_LINK_KEY, '1')
    else localStorage.removeItem(LEAVE_AFTER_LINK_KEY)
  } catch {
    // 무시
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

// 연결하고 나가기를 고른 채 돌아왔는지(한 번 읽으면 지운다)
export function takeLeaveAfterLink() {
  try {
    const v = localStorage.getItem(LEAVE_AFTER_LINK_KEY) === '1'
    localStorage.removeItem(LEAVE_AFTER_LINK_KEY)
    return v
  } catch {
    return false
  }
}

// 이 기기에서 나가기 / 로그아웃: 서버에서 이 기기 토큰을 끊는다(실패해도 기기에서는 지운다)
export async function logoutDevice(token) {
  try {
    await apiFetch('/api/account/logout', { method: 'POST', token })
  } catch {
    // 이미 끊긴 토큰 등
  }
}

// 다른 기기에서 불러오기: 일회용 코드 → 계정에 묶인 사이마다 이 기기용 토큰(이미 가진 사이는 서버가 건너뜀)
export async function redeemAll(code) {
  const { tokens } = await apiFetch('/api/account/redeem', { method: 'POST', body: { code, deviceTokens: getTokens() } })
  return tokens ?? []
}

// 로그인 직후 고른 사이만 계정에 묶는다. fromToken = 이미 계정에 묶인 사이의 토큰
export async function linkDevice(fromToken, tokens) {
  const { results } = await apiFetch('/api/account/link-device', { method: 'POST', token: fromToken, body: { tokens } })
  return results ?? []
}
