export const HOUR = 60 * 60 * 1000
export const ANSWER_WINDOW = 24 * HOUR

// 서버의 "지금". 개발 도구(DEV_TOOLS=1)가 켜져 있을 때만 X-Debug-Now 헤더로 바꿀 수 있다.
// 24시간 마감·하루 초기화·30일 삭제를 기다리지 않고 확인하기 위한 장치 (카드 규칙 7).
// 값: Unix 밀리초 또는 ISO 날짜 문자열. 배포 환경에서는 헤더를 무시한다.
export function getNow(c) {
  if (c.env.DEV_TOOLS === '1') {
    const raw = c.req.header('X-Debug-Now')
    if (raw) {
      const t = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw)
      if (!Number.isNaN(t)) return t
    }
  }
  return Date.now()
}
