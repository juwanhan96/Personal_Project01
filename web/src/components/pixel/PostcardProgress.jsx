import { chapterName, progressOf } from '../../lib/progress'

// 엽서 진행 막대. 규칙(10의 배수에서 10/10 + 완성 표시, 책의 장은 순서말)은 lib/progress.js
export default function PostcardProgress({ storyCount = 0, small = false }) {
  const p = progressOf(storyCount)
  const label = p.complete ? `${chapterName(p.chapter)} 완성` : `${chapterName(p.chapter)}까지 엽서 ${p.filled}장 모음, 10장 중`
  return (
    <span className={`postcard-progress${small ? ' is-small' : ''}`} role="img" aria-label={label}>
      {!small && <span className="gm gm-12 progress-word">엽서</span>}
      <span className="progress-cells" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className={i < p.filled ? 'on' : ''} />
        ))}
      </span>
      {/* 숫자는 Pretendard 고정폭 숫자(tabular-nums) + 고정 폭 칸: 1/10 ↔ 10/10이 바뀌어도 막대가 흔들리지 않는다 */}
      <span className="progress-num" aria-hidden>
        {p.filled}/10
      </span>
      {p.complete && !small && <span className="gm gm-12 progress-done">{chapterName(p.chapter)} 완성!</span>}
    </span>
  )
}
