import { useEffect, useState } from 'react'
import { PixelArt } from './Pixel'
import { LETTER_HEART, SPARKLE, bigSealRows, envelopeFlapRows, envelopePocketRows, sealHalf } from '../../lib/pixels'

const POCKET = envelopePocketRows()
const FLAP_CLOSED = envelopeFlapRows(true)
const FLAP_OPEN = envelopeFlapRows(false)
const SEAL = bigSealRows()
const SEAL_LEFT = sealHalf(SEAL, 'left')
const SEAL_RIGHT = sealHalf(SEAL, 'right')

// 단계: 0 닫힌 봉투(덮개 끝 인장) → 1 인장이 두 조각으로 깨지고 덮개가 위로 젖혀짐
//       → 2 엽서가 봉투 안에서 올라옴 → 3 앰버 반짝이. 모든 움직임은 steps()로 끊어지게(CSS).
const STAGE_AT = [0, 700, 1350, 2200] // ms

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

// 시작 화면 가운데 픽셀 봉투. 화면에 처음 들어올 때 한 번(약 2초), 동작 줄이기면 마지막 상태로 바로.
// 연출과 상관없이 아래 버튼은 바로 누를 수 있다(이 컴포넌트는 그림만).
export default function StartEnvelope() {
  const [stage, setStage] = useState(() => (reducedMotion() ? 3 : 0))
  // 처음 한 번만(동작 줄이기면 이미 마지막 단계)
  useEffect(() => {
    if (reducedMotion()) return
    const timers = STAGE_AT.slice(1).map((ms, i) => setTimeout(() => setStage(i + 1), ms))
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <div className={`start-envelope stage-${stage}`} role="img" aria-label="사이 Sai, 봉투에서 꺼낸 엽서">
      {[
        ['spark-1', 4],
        ['spark-2', 3],
        ['spark-3', 4],
        ['spark-4', 3],
      ].map(([cls, scale]) => (
        <span key={cls} className={`env-spark ${cls}`} aria-hidden>
          <PixelArt rows={SPARKLE} scale={scale} />
        </span>
      ))}
      <span className="env-back" aria-hidden />
      <span className="env-flap-open" aria-hidden>
        <PixelArt rows={FLAP_OPEN} scale={5} />
      </span>
      {/* 엽서는 이 칸 안에서만 움직인다: 봉투 입구 아래로는 잘려서 보이지 않는다 */}
      <span className="env-clip" aria-hidden>
        <span className="env-letter">
          <PixelArt rows={LETTER_HEART} scale={5} />
          <span className="gm env-title">사이</span>
          <span className="gm gm-12 env-en">Sai</span>
        </span>
      </span>
      <span className="env-pocket" aria-hidden>
        <PixelArt rows={POCKET} scale={5} />
      </span>
      <span className="env-flap-closed" aria-hidden>
        <PixelArt rows={FLAP_CLOSED} scale={5} />
      </span>
      <span className="env-seal" aria-hidden>
        <span className="env-seal-half seal-l">
          <PixelArt rows={SEAL_LEFT} scale={4} />
        </span>
        <span className="env-seal-half seal-r">
          <PixelArt rows={SEAL_RIGHT} scale={4} />
        </span>
      </span>
    </div>
  )
}
