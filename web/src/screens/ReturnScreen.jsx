import { useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { getTokens } from '../lib/session'
import { startRestore } from '../lib/account'
import { groupCode } from '../lib/share'
import { FORM_ERRORS, RETURN_COPY } from '../lib/messages'
import FieldError from '../components/FieldError'
import LoginButtons from '../components/LoginButtons'

const clean = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)

// 쓰던 공간으로 돌아가기: 다시 초대 코드(8자리) / 열쇠 코드(12자리) / 로그인해 둔 계정.
// 잘못된 코드를 여러 번 넣으면 서버가 잠시 막는다(그 안내도 서버 문구 그대로 보여 준다).
export default function ReturnScreen({ initialCode = '', onDone, onBack, backLabel = '← 처음으로' }) {
  const [code, setCode] = useState(clean(initialCode))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [missing, setMissing] = useState(false)
  const codeRef = useRef(null)

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    // 버튼은 항상 누를 수 있다. 코드 길이가 맞지 않으면 칸 아래 안내 + 포커스
    if (code.length !== 8 && code.length !== 12) {
      setMissing(true)
      codeRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      onDone(await apiFetch('/api/spaces/return', { method: 'POST', body: { code, deviceTokens: getTokens() } }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="form-screen" onSubmit={submit}>
      <button type="button" className="link-back" onClick={onBack}>
        {backLabel}
      </button>
      <h1 className="form-title">{RETURN_COPY.title}</h1>

      <label className="field">
        <span className="field-label">{RETURN_COPY.codeLabel}</span>
        <input
          className="code-input return-input"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          value={code.length > 0 ? groupCode(code) : ''}
          maxLength={14}
          onChange={(e) => {
            setCode(clean(e.target.value))
            setMissing(false)
          }}
          placeholder="ABCD-2345"
          autoFocus={!initialCode}
          ref={codeRef}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? 'return-error' : undefined}
        />
        <FieldError id="return-error">{missing && FORM_ERRORS.returnCode}</FieldError>
        <span className="field-help">{RETURN_COPY.codeHelp}</span>
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" aria-busy={busy || undefined}>
        {busy ? '들어가는 중…' : RETURN_COPY.submit}
      </button>

      <div className="restore-box">
        <span className="field-label">{RETURN_COPY.loginTitle}</span>
        <p className="field-help">{RETURN_COPY.loginHelp}</p>
        <LoginButtons onPick={startRestore} />
      </div>
    </form>
  )
}
