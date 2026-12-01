import { CATEGORY_LABELS } from '../../lib/labels'
import { HEART_COPY, NEXT_COPY } from '../../lib/messages'
import { PixelArt } from '../pixel/Pixel'
import { HEART_5, fill, stampRows } from '../../lib/pixels'

// 우표 = 카테고리. 단계는 숫자 대신 우표 안쪽 바탕의 농도로 은은하게(1단계 종이색 → 3단계 연한 앰버)
const LEVEL_TONE = { 1: 'p', 2: 'p', 3: 'a' }

// 픽셀 테두리 질문 엽서. 위에 'TO. 두 사람 이름' + 작은 픽셀 하트, 오른쪽에 카테고리 우표.
// compact: 서로의 답장이 열린 뒤 질문을 한두 줄로 접는다.
export default function PostcardQuestion({ question, bonus = false, names, compact = false }) {
  const isHeart = question.category === 'heart'
  const author = isHeart ? HEART_COPY.author(question) : null
  const icon = isHeart ? 'heart' : bonus ? 'bonus' : question.category
  const label = isHeart ? CATEGORY_LABELS.heart : CATEGORY_LABELS[question.category]
  return (
    <div className={`postcard anim-rise${compact ? ' is-compact' : ''}`}>
      <div className="postcard-top">
        <span className="gm gm-12 postcard-to">TO. {names}</span>
        <PixelArt rows={stampRows(icon, isHeart || bonus ? 'p' : LEVEL_TONE[question.level] ?? 'p')} scale={compact ? 3 : 4} label={`${label} 우표`} />
      </div>
      <div className="chips postcard-chips">
        <span className="chip chip-cat">{label}</span>
        {author && <span className="chip chip-author">{author}</span>}
        {bonus && <span className="chip chip-bonus">{NEXT_COPY.bonusChip}</span>}
      </div>
      <p className="postcard-question">{question.text}</p>
      {!compact && (
        <span className="postcard-heart" aria-hidden>
          <PixelArt rows={fill(HEART_5, 't')} scale={3} />
        </span>
      )}
    </div>
  )
}
