import { useState } from 'react'
import LoginButtons from './LoginButtons'
import { startLink } from '../lib/account'
import { LOGIN_COPY } from '../lib/messages'

// 로그인 화면(머리글의 [로그인], 옵션의 [로그인하기]에서 연다).
// 실제 카카오·구글 버튼은 여기서 공식 모양으로 보여 준다.
export default function LoginSheet({ token, onClose }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function pick(provider) {
    setBusy(true)
    try {
      await startLink(token, provider)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={LOGIN_COPY.sheetTitle} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{LOGIN_COPY.sheetTitle}</h2>
          <button type="button" className="notice-close" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="field-help">{LOGIN_COPY.sheetHelp}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <LoginButtons onPick={pick} disabled={busy} />
        <p className="hint">{LOGIN_COPY.sheetNote}</p>
      </div>
    </div>
  )
}
