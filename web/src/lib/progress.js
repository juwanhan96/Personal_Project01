// 엽서 진행 막대 [■■■□□□□□□□] N/10 = 책의 한 장까지 모은 엽서 수(점수·레벨 아님).
// 10의 배수(0 제외)에서는 0/10이 되지 않게 10/10 가득 + "첫 번째 장 완성!", 다음 엽서가 공개되면 1/10부터.
const ORDINAL = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

export function chapterName(n) {
  return `${ORDINAL[n - 1] ?? n} 번째 장`
}

// storyCount → { filled: 막대 칸 수, chapter: 지금 채우는(또는 막 완성한) 장 번호, complete, left: 남은 엽서 수 }
export function progressOf(storyCount = 0) {
  const n = Math.max(0, storyCount)
  if (n > 0 && n % 10 === 0) return { filled: 10, chapter: n / 10, complete: true, left: 0 }
  return { filled: n % 10, chapter: Math.floor(n / 10) + 1, complete: false, left: 10 - (n % 10) }
}

// 책의 장 문구: '장'이 겹치지 않게 책의 장은 순서말, 엽서는 "엽서 N장"
export function chapterText(storyCount) {
  const p = progressOf(storyCount)
  return p.complete ? `${chapterName(p.chapter)} 완성!` : `${chapterName(p.chapter)}까지 엽서 ${p.left}장 남았어요`
}
