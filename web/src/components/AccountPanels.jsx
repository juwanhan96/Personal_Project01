import { useState } from 'react'
import { apiFetch } from '../lib/api'
import { logoutDevice, startLink } from '../lib/account'
import { clearToken } from '../lib/session'
import { appLink, copyText, groupCode, shareLink } from '../lib/share'
import { useProviders } from '../lib/useProviders'
import { ACCOUNT_COPY, ACCOUNT_SECTION, INVITE_COPY, KEY_COPY, LEAVE_COPY, REJOIN_COPY } from '../lib/messages'
import { ProviderButton } from './LoginButtons'

function useFlash() {
  const [on, setOn] = useState(null)
  return [
    on,
    (key, ok) => {
      if (!ok) return
      setOn(key)
      setTimeout(() => setOn(null), 1500)
    },
  ]
}

// 옵션 시트 · 내 계정: 연결 상태 / [로그인하기](로그인 화면으로)
export function AccountSection({ account, onLogin }) {
  return (
    <div className="choices">
      <span className="field-label">{ACCOUNT_SECTION.title}</span>
      {account?.linked ? (
        <p className="account-linked">✓ {ACCOUNT_COPY.linkedAs(account.provider, account.name)}</p>
      ) : (
        <div className="account-row">
          <p className="field-help">{ACCOUNT_SECTION.guest}</p>
          <button type="button" className="btn btn-small btn-primary" onClick={onLogin}>
            {ACCOUNT_SECTION.login}
          </button>
        </div>
      )}
    </div>
  )
}

// 옵션 시트 · OO님 다시 초대하기: 상대 자리 전용 코드. 지금 유효한 코드 하나만 보여 준다.
export function RejoinSection({ me, token, onMe }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [flash, setFlash] = useFlash()
  const name = me.partner.nickname
  const code = me.rejoin?.code

  async function make() {
    setBusy(true)
    setError(null)
    try {
      onMe(await apiFetch('/api/spaces/rejoin-code', { method: 'POST', token }))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="choices rejoin">
      <span className="field-label">{REJOIN_COPY.title(name)}</span>
      <p className="field-help">{REJOIN_COPY.help(name)}</p>
      {code ? (
        <div className="code-box">
          <p className="code-box-code" aria-label={`다시 초대 코드 ${code.split('').join(' ')}`}>
            {groupCode(code)}
          </p>
          <div className="invite-actions">
            <button type="button" className="btn btn-small" onClick={async () => setFlash('copy', await copyText(code))}>
              {flash === 'copy' ? INVITE_COPY.copied : '복사'}
            </button>
            <button
              type="button"
              className="btn btn-small"
              onClick={async () => setFlash('share', await shareLink({ text: REJOIN_COPY.shareText(groupCode(code)), url: appLink(`return=${code}`) }))}
            >
              {flash === 'share' ? INVITE_COPY.copied : '링크 보내기'}
            </button>
            <button type="button" className="btn btn-small" disabled={busy} onClick={make}>
              {REJOIN_COPY.remake}
            </button>
          </div>
          <p className="hint">{REJOIN_COPY.remakeHelp}</p>
        </div>
      ) : (
        <button type="button" className="btn btn-small rejoin-make" disabled={busy} onClick={make}>
          {REJOIN_COPY.make}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// 옵션 시트 · 내 열쇠 코드(예비). 눌러야 보이고, 나에게만 보인다.
export function KeySection({ token }) {
  const [code, setCode] = useState(null)
  const [error, setError] = useState(null)
  const [flash, setFlash] = useFlash()
  async function show() {
    try {
      setCode((await apiFetch('/api/spaces/key-code', { token })).keyCode)
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <div className="choices">
      <span className="field-label">{KEY_COPY.title}</span>
      <p className="field-help">{KEY_COPY.help}</p>
      {code ? (
        <div className="code-box">
          <p className="code-box-code is-key">{groupCode(code)}</p>
          <div className="invite-actions">
            <button type="button" className="btn btn-small" onClick={async () => setFlash('copy', await copyText(code))}>
              {flash === 'copy' ? INVITE_COPY.copied : '복사'}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-small key-show" onClick={show}>
          {KEY_COPY.show}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// 옵션 시트 · 이 기기에서 나가기
// - 계정 연결한 사람: [로그아웃]
// - 비회원: [이 기기에서 나가기] → [카카오로 연결하고 나가기](추천) / [그냥 나가기]
export function LeaveSection({ account, token, onLeft }) {
  const providers = useProviders()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function leave(info) {
    setBusy(true)
    await logoutDevice(token)
    clearToken()
    onLeft(info)
  }

  async function justLeave() {
    setBusy(true)
    let keyCode = null
    try {
      // 나간 뒤에는 볼 수 없으므로 나가기 전에 열쇠 코드를 받아 둔다
      keyCode = (await apiFetch('/api/spaces/key-code', { token })).keyCode
    } catch {
      // 받지 못해도 나가기는 진행
    }
    await leave({ message: LEAVE_COPY.afterLeave, keyCode })
  }

  async function linkAndLeave() {
    setBusy(true)
    try {
      await startLink(token, 'kakao', null, { leaveAfter: true })
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  if (account?.linked) {
    return (
      <div className="choices leave">
        <span className="field-label">{LEAVE_COPY.title}</span>
        <p className="field-help">{LEAVE_COPY.logoutHelp}</p>
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => leave({ message: LEAVE_COPY.afterLogout })}>
          {LEAVE_COPY.logout}
        </button>
      </div>
    )
  }

  return (
    <div className="choices leave">
      <span className="field-label">{LEAVE_COPY.title}</span>
      {!asking ? (
        <button type="button" className="btn btn-small" onClick={() => setAsking(true)}>
          {LEAVE_COPY.leave}
        </button>
      ) : (
        <div className="leave-ask">
          <p className="leave-warn">{LEAVE_COPY.warn}</p>
          {providers?.includes('kakao') && (
            <div className="leave-recommended">
              <span className="chip">{LEAVE_COPY.recommended}</span>
              <ProviderButton provider="kakao" label={LEAVE_COPY.linkAndLeave} disabled={busy} onClick={linkAndLeave} />
            </div>
          )}
          <div className="invite-actions">
            <button type="button" className="btn btn-small" disabled={busy} onClick={justLeave}>
              {LEAVE_COPY.justLeave}
            </button>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => setAsking(false)}>
              {LEAVE_COPY.cancel}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
