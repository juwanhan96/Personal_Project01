import { CATEGORY_LABELS, LEVEL_LABELS } from '../lib/labels'

// 앞면(질문)과 뒷면(도착 안내)을 가진 카드. flipped가 되면 3D로 뒤집힌다.
// compact: 서로의 답이 열린 뒤에는 질문 한두 줄 높이로 접어 답이 바로 보이게 한다.
export default function QuestionCard({ question, flipped, compact = false }) {
  const isHeart = question.category === 'heart'
  const chips = (
    <div className="chips">
      <span className="chip chip-cat">{CATEGORY_LABELS[question.category]}</span>
      {!isHeart && <span className="chip">{question.level}단계</span>}
    </div>
  )

  if (compact) {
    return (
      <div className={`mini-card cat-${question.category}`}>
        {chips}
        <p className="mini-question">{question.text}</p>
      </div>
    )
  }

  return (
    <div className={`flip ${flipped ? 'is-flipped' : ''}`}>
      <div className="flip-inner">
        <div className="face face-back" aria-hidden={flipped}>
          <span className="back-heart">♥</span>
          <p className="back-title">오늘의 카드</p>
          <p className="back-sub">
            {isHeart ? '속마음 카드가 도착했어요' : `${LEVEL_LABELS[question.level]} 이야기가 도착했어요`}
          </p>
        </div>
        <div className={`face face-front cat-${question.category}`} aria-hidden={!flipped}>
          {chips}
          <p className="question">{question.text}</p>
          <p className="card-foot">우리 사이에</p>
        </div>
      </div>
    </div>
  )
}
