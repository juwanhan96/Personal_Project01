import { useState } from 'react'
import { apiFetch } from '../lib/api'
import { getTokens } from '../lib/session'

const NICKNAME_MAX = 12

export default function JoinScreen({ initialCode = '', onDone, onBack }) {
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, 6))
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const valid = /^[A-Z0-9]{6}$/.test(code) && nickname.trim().length > 0

  async function submit(e) {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    try {
      onDone(await apiFetch('/api/spaces/join', { method: 'POST', body: { inviteCode: code, nickname: nickname.trim(), deviceTokens: getTokens() } }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="form-screen" onSubmit={submit}>
      <button type="button" className="link-back" onClick={onBack}>
        ← 처음으로
      </button>
      <h1 className="form-title">초대 코드로 들어가기</h1>

      <label className="field">
        <span className="field-label">초대 코드 6자리</span>
        <input
          className="code-input"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          value={code}
          maxLength={6}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          placeholder="ABC234"
          autoFocus={!initialCode}
        />
      </label>

      <label className="field">
        <span className="field-label">내 닉네임</span>
        <input
          type="text"
          value={nickname}
          maxLength={NICKNAME_MAX}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="상대에게 보일 이름"
          autoFocus={Boolean(initialCode)}
        />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={!valid || busy}>
        {busy ? '들어가는 중…' : '들어가기'}
      </button>
    </form>
  )
}
