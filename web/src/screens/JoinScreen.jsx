import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { getTokens } from '../lib/session'
import { RELATIONS } from '../lib/labels'
import { FORM_ERRORS, INVITE_JOIN_COPY, MAILBOX_COPY, START_COPY } from '../lib/messages'
import FieldError from '../components/FieldError'

const NICKNAME_MAX = 12

// 초대 코드로 들어가기. 초대 링크(?code=)로 왔으면 먼저 미리보기: "○○님의 초대예요. 새 사이로 들어갈까요?"
// - 이 기기가 이미 그 사이에 있으면 onOpenExisting(기기 토큰 순번)으로 그 사이로 보낸다
// - 5개가 꽉 찼거나 이미 두 사람인 사이면 들어가기 대신 안내
// 지금 보던 사이에서 나가지 않고 새 사이가 더해진다.
export default function JoinScreen({ initialCode = '', onDone, onBack, onOpenExisting, backLabel = '← 처음으로', hasSpaces = false }) {
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, 6))
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [preview, setPreview] = useState(initialCode ? 'loading' : null)
  const [missing, setMissing] = useState({}) // 누를 때 빠진 칸: { code, nickname }
  const codeRef = useRef(null)
  const nicknameRef = useRef(null)

  useEffect(() => {
    if (!initialCode) return
    let alive = true
    apiFetch('/api/spaces/invite-preview', { method: 'POST', body: { inviteCode: initialCode, deviceTokens: getTokens() } })
      .then((p) => {
        if (!alive) return
        if (p.held !== null && onOpenExisting) onOpenExisting(p.held)
        else setPreview(p)
      })
      .catch((e) => {
        if (!alive) return
        setPreview(null)
        setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [initialCode, onOpenExisting])

  if (preview === 'loading') return <p className="empty">{INVITE_JOIN_COPY.checking}</p>
  const blocked = preview?.limitReached ? MAILBOX_COPY.full : preview?.full ? INVITE_JOIN_COPY.full : null

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    // 버튼은 항상 누를 수 있다. 빠진 칸이 있으면 그 칸 아래 안내 + 첫 빠진 칸으로 포커스
    const miss = { code: !/^[A-Z0-9]{6}$/.test(code), nickname: nickname.trim().length === 0 }
    if (miss.code || miss.nickname) {
      setMissing(miss)
      const target = miss.code ? codeRef : nicknameRef
      target.current?.focus()
      return
    }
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
        {backLabel}
      </button>
      {preview ? (
        <>
          <h1 className="form-title">{INVITE_JOIN_COPY.title(preview.inviterName)}</h1>
          <p className="field-help">{INVITE_JOIN_COPY.sub(RELATIONS[preview.relation])}</p>
          {hasSpaces && !blocked && <p className="hint">{INVITE_JOIN_COPY.keep}</p>}
        </>
      ) : (
        <h1 className="form-title">{START_COPY.joinTitle}</h1>
      )}
      {blocked ? (
        <p className="notice" role="status">
          {blocked}
        </p>
      ) : (
        <>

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
          onChange={(e) => {
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
            setMissing((m) => ({ ...m, code: false }))
          }}
          placeholder="ABC234"
          autoFocus={!initialCode}
          ref={codeRef}
          aria-invalid={missing.code || undefined}
          aria-describedby={missing.code ? 'code-error' : undefined}
        />
        <FieldError id="code-error">{missing.code && FORM_ERRORS.inviteCode}</FieldError>
      </label>

      <label className="field">
        <span className="field-label">내 닉네임</span>
        <input
          type="text"
          value={nickname}
          maxLength={NICKNAME_MAX}
          onChange={(e) => {
            setNickname(e.target.value)
            setMissing((m) => ({ ...m, nickname: false }))
          }}
          placeholder="상대에게 보일 이름"
          autoFocus={Boolean(initialCode)}
          ref={nicknameRef}
          aria-invalid={missing.nickname || undefined}
          aria-describedby={missing.nickname ? 'nickname-error' : undefined}
        />
        <FieldError id="nickname-error">{missing.nickname && FORM_ERRORS.nickname}</FieldError>
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" aria-busy={busy || undefined}>
        {busy ? '들어가는 중…' : START_COPY.joinSubmit}
      </button>
        </>
      )}
    </form>
  )
}
