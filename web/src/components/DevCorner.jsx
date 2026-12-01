import { useState } from 'react'
import { devTimeOffset, resetThisBrowser, setDevTimeOffset } from '../lib/devtools'
import './DevCorner.css'

const HOUR = 60 * 60 * 1000

function formatOffset(ms) {
  if (!ms) return '지금'
  const h = Math.round(ms / HOUR)
  return h % 24 === 0 ? `+${h / 24}일` : `+${h}시간`
}

// 개발 모드에서만 화면 구석에 작게 뜨는 도구 (App에서 import.meta.env.DEV일 때만 그린다)
export default function DevCorner() {
  const [open, setOpen] = useState(false)
  const offset = devTimeOffset()

  function shift(ms) {
    setDevTimeOffset(ms === 0 ? 0 : offset + ms)
    window.location.reload()
  }

  function reset() {
    if (!window.confirm('이 브라우저에 저장된 공간·토큰 정보를 지우고 시작 화면으로 돌아갈까요?\n(서버의 공간은 지워지지 않아요)')) return
    resetThisBrowser()
    window.location.assign(window.location.pathname)
  }

  return (
    <div className="dev-corner">
      {open && (
        <div className="dev-panel">
          <p className="dev-title">개발 모드</p>
          <button type="button" onClick={reset}>
            이 브라우저 초기화
          </button>
          <p className="dev-title">시각 이동 · {formatOffset(offset)}</p>
          <div className="dev-row">
            <button type="button" onClick={() => shift(HOUR)}>
              +1시간
            </button>
            <button type="button" onClick={() => shift(24 * HOUR)}>
              +1일
            </button>
            <button type="button" onClick={() => shift(0)} disabled={!offset}>
              되돌리기
            </button>
          </div>
        </div>
      )}
      <button type="button" className={`dev-toggle${offset ? ' is-shifted' : ''}`} onClick={() => setOpen(!open)} aria-label="개발 도구">
        {offset ? `DEV ${formatOffset(offset)}` : 'DEV'}
      </button>
    </div>
  )
}
