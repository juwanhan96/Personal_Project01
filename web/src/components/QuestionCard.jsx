import { categories, levels } from '../data/questions'

// 앞면(질문)과 뒷면(도착 안내)을 가진 카드. flipped가 되면 3D로 뒤집힌다.
export default function QuestionCard({ question, flipped }) {
  const category = categories[question.category]
  return (
    <div className={`flip ${flipped ? 'is-flipped' : ''}`}>
      <div className="flip-inner">
        <div className="face face-back" aria-hidden={flipped}>
          <span className="back-heart">♥</span>
          <p className="back-title">오늘의 카드</p>
          <p className="back-sub">{levels[question.level]} 이야기가 도착했어요</p>
        </div>
        <div className={`face face-front cat-${question.category}`} aria-hidden={!flipped}>
          <div className="chips">
            <span className="chip chip-cat">{category?.label}</span>
            <span className="chip">{question.level}단계</span>
          </div>
          <p className="question">{question.text}</p>
          <p className="card-foot">우리 사이에</p>
        </div>
      </div>
    </div>
  )
}
