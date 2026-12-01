import { PixelArt } from './Pixel'
import { HEART_7 } from '../../lib/pixels'

// 하트 프로필: 사람 얼굴 대신 쓰는 각자의 픽셀 하트(인장 색 테두리).
// tone: 'me'(테라코타 하트, 봉랍 레드 테두리) / 'partner'(세이지 하트, 진한 초록 테두리)
// relation이 있으면 테두리를 관계 강조색으로(우편함: 커플 테라코타, 부부 봉랍 레드, 부모와 자녀 세이지)
const TONES = {
  me: { heart: 't', border: 'var(--seal)' },
  partner: { heart: 's', border: 'var(--sage-ink)' },
}
const REL_HEART = { couple: 't', married: 'r', parent_child: 's' }

export default function HeartProfile({ tone = 'partner', relation, size = 36 }) {
  const heart = relation ? REL_HEART[relation] ?? 't' : TONES[tone].heart
  const border = relation ? `var(--rel-${relation})` : TONES[tone].border
  return (
    <span className="heart-profile" style={{ width: size, height: size, borderColor: border }} aria-hidden>
      <PixelArt rows={HEART_7.map((r) => r.replaceAll('x', heart))} scale={Math.max(2, Math.round(size / 12))} />
    </span>
  )
}
