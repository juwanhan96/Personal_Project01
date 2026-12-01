import { CATEGORY_LABELS, LEVEL_LABELS } from '../lib/labels'
import { HEART_COPY, NEXT_COPY } from '../lib/messages'

// 앞면(질문)과 뒷면(도착 안내)을 가진 카드. flipped가 되면 3D로 뒤집힌다.
// compact: 서로의 답이 열린 뒤에는 질문 한두 줄 높이로 접어 답이 바로 보이게 한다.
// 속마음 카드: 뒷면 색과 문구가 다르고, 앞면에 '속마음' + "OO님이 남긴 이야기"를 표시해 서비스 질문과 구분한다.
export default function QuestionCard({ question, flipped, compact = false, bonus = false }) {
  const isHeart = question.category === 'heart'
  const author = isHeart ? HEART_COPY.author(question) : null
  const chips = (
    <div className="chips">
      <span className="chip chip-cat">{isHeart ? `♡ ${CATEGORY_LABELS.heart}` : CATEGORY_LABELS[question.category]}</span>
      {!isHeart && <span className="chip">{question.level}단계</span>}
      {author && <span className="chip chip-author">{author}</span>}
      {bonus && <span className="chip chip-bonus">{NEXT_COPY.bonusChip}</span>}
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
        <div className={`face face-back${isHeart ? ' is-heart' : ''}`} aria-hidden={flipped}>
          <span className="back-heart">{isHeart ? '♡' : '♥'}</span>
          <p className="back-title">{isHeart ? HEART_COPY.backTitle : bonus ? '보너스 카드' : '오늘의 카드'}</p>
          <p className="back-sub">
            {isHeart ? HEART_COPY.backSub(question) : `${LEVEL_LABELS[question.level]} 이야기가 도착했어요`}
          </p>
        </div>
        <div className={`face face-front cat-${question.category}`} aria-hidden={!flipped}>
          {chips}
          <p className="question">{question.text}</p>
          <p className="card-foot">사이 · Sai</p>
        </div>
      </div>
    </div>
  )
}
