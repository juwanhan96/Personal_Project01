// 개발 모드 전용 도구. import.meta.env.DEV가 false인 배포 빌드에서는 쓰이지 않고 빌드에서 빠진다.
// 11단계 배포 전 정리 때 배포 빌드(dist)에 남아 있지 않은지 확인한다.

const OFFSET_KEY = 'uri-dev-time-offset'

// ── 시각 이동: 서버에 X-Debug-Now 헤더로 "지금"을 바꿔 보낸다 (서버도 DEV_TOOLS=1일 때만 받음)
export function devTimeOffset() {
  if (!import.meta.env.DEV) return 0
  try {
    return Number(localStorage.getItem(OFFSET_KEY)) || 0
  } catch {
    return 0
  }
}

export function setDevTimeOffset(ms) {
  try {
    if (ms) localStorage.setItem(OFFSET_KEY, String(ms))
    else localStorage.removeItem(OFFSET_KEY)
  } catch {
    // 무시
  }
}

// ── 이 브라우저 초기화: 이 서비스가 이 브라우저에 저장한 값(uri-로 시작)만 지운다
export function resetThisBrowser() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('uri-'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    // 무시
  }
}
