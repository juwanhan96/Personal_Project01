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
      <span className="gm gm-12 progress-num" aria-hidden>
        {p.filled}/10
      </span>
      {p.complete && !small && <span className="gm gm-12 progress-done">{chapterName(p.chapter)} 완성!</span>}
    </span>
  )
}
