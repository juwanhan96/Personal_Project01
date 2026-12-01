import { LEVEL_LABELS } from '../../lib/labels'
import { HEART_COPY, POSTCARD_COPY } from '../../lib/messages'
import { PixelArt } from '../pixel/Pixel'
import { sealRows } from '../../lib/pixels'

const MY_SEAL = sealRows('t', 'r')

// 도착: 화면 가운데 연한 봉투 + 덮개 위 하트 인장 + [▶ 엽서 열기]
// 봉투는 종이(읽는 곳)라 부드러운 선으로, 인장만 픽셀로 그린다.
export default function Envelope({ question, bonus, partnerName, paused, onOpen }) {
  const isHeart = question.category === 'heart'
  const title = isHeart ? HEART_COPY.backSub(question) : bonus ? POSTCARD_COPY.arrivedBonus : POSTCARD_COPY.arrived
  const sub = isHeart
    ? POSTCARD_COPY.heartSub
    : `${partnerName ? POSTCARD_COPY.together(partnerName) : POSTCARD_COPY.alone} · ${LEVEL_LABELS[question.level]} 이야기`
  return (
    <div className="envelope-wrap">
      <div className="envelope anim-rise" aria-hidden>
        <svg viewBox="0 0 240 160" width="240" height="160">
          <rect x="1" y="1" width="238" height="158" rx="10" fill="var(--terracotta-soft)" stroke="#E8C3B5" />
          <path d="M2 150 L104 82 M238 150 L136 82" stroke="#E8C3B5" strokeWidth="1.5" fill="none" />
          <path d="M2 8 Q2 2 10 2 H230 Q238 2 238 8 L130 92 Q120 100 110 92 Z" fill="#F9E6DE" stroke="#E8C3B5" />
        </svg>
        <span className="envelope-seal">
          <PixelArt rows={MY_SEAL} scale={4} />
        </span>
      </div>
      <p className="envelope-title">{title}</p>
      <p className="envelope-sub">{sub}</p>
      <button type="button" className="btn btn-primary" onClick={onOpen}>
        {POSTCARD_COPY.open}
      </button>
      <p className="hint">{paused ? POSTCARD_COPY.pausedHint : POSTCARD_COPY.windowHint}</p>
    </div>
  )
}
