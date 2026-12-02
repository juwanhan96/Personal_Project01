import { useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { linkDevice, logoutDevice, startLink } from '../lib/account'
import { loadMailbox } from '../lib/mailbox'
import { removeToken } from '../lib/session'
import { appLink, copyText, groupCode, shareLink } from '../lib/share'
import { useProviders } from '../lib/useProviders'
import { ACCOUNT_COPY, ACCOUNT_SECTION, FORM_ERRORS, INVITE_COPY, KEY_COPY, LEAVE_COPY, REJOIN_COPY, SELF_COPY, spaceTitle } from '../lib/messages'
import FieldError from './FieldError'
import { RELATIONS } from '../lib/labels'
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

// 옵션 시트 · 나가기 (여러 사이, 16단계: [이 사이에서 나가기]와 [로그아웃](기기 전체)을 나눈다)
// - 계정 연결한 사람: [이 사이에서 나가기](이 사이 토큰만) / [로그아웃](이 기기의 모든 사이)
//   로그아웃 전에 계정에 묶이지 않은 사이가 있으면 경고: [계정에 묶고 로그아웃] / [그 사이는 이 기기에 남기고 로그아웃]
//   묶이지 않은 사이의 토큰은 말없이 지우지 않는다.
// - 비회원: [이 사이에서 나가기] → [카카오로 연결하고 나가기](추천) / [그냥 나가기]
// onLeft(info): 기기에서 토큰을 지운 뒤 부른다(남은 사이가 있으면 우편함·그 사이로, 없으면 시작 화면)
export function LeaveSection({ account, token, onLeft }) {
  const providers = useProviders()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function leave(info) {
    setBusy(true)
    await logoutDevice(token)
    removeToken(token)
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
        <p className="field-help">{LEAVE_COPY.leaveLinkedHelp}</p>
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => leave({ message: LEAVE_COPY.afterLeaveLinked })}>
          {LEAVE_COPY.leave}
        </button>
        <LogoutControl token={token} onLeft={onLeft} />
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

// 옵션 시트 · 이 사이: 별칭(나만 보는 사이 이름) · 내 닉네임(상대에게 보이는 이름). 사이마다 따로, 서버에 저장
export function SelfSection({ me, token, onMe }) {
  const relation = RELATIONS[me.space.relation]
  const [alias, setAlias] = useState(me.member.alias ?? '')
  const [nickname, setNickname] = useState(me.member.nickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [flash, setFlash] = useFlash()
  const [missing, setMissing] = useState(null) // 'nickname'(빈 칸) | 'nochange'(바뀐 게 없음), devlog 20
  const nicknameRef = useRef(null)
  const changed = alias.trim() !== (me.member.alias ?? '') || nickname.trim() !== me.member.nickname

  async function save(e) {
    e.preventDefault()
    if (busy) return
    // [저장]은 항상 누를 수 있다. 빈 닉네임은 칸 아래 안내 + 포커스, 바뀐 게 없으면 짧게 알리고 사라짐
    if (!nickname.trim()) {
      setMissing('nickname')
      nicknameRef.current?.focus()
      return
    }
    if (!changed) {
      setMissing('nochange')
      setTimeout(() => setMissing((m) => (m === 'nochange' ? null : m)), 1800)
      return
    }
    setBusy(true)
    setError(null)
    try {
      onMe(await apiFetch('/api/spaces/me', { method: 'PATCH', token, body: { alias, nickname } }))
      setFlash('saved', true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="choices self" onSubmit={save}>
      <span className="field-label">{SELF_COPY.title}</span>
      <label className="field">
        <span className="field-label">{SELF_COPY.aliasLabel}</span>
        <input
          type="text"
          value={alias}
          maxLength={12}
          placeholder={spaceTitle(null, me.partner?.nickname, relation)}
          onChange={(e) => {
            setAlias(e.target.value)
            setMissing(null)
          }}
        />
        <small className="field-help">{SELF_COPY.aliasHelp}</small>
      </label>
      <label className="field">
        <span className="field-label">{SELF_COPY.nicknameLabel}</span>
        <input
          type="text"
          value={nickname}
          maxLength={12}
          ref={nicknameRef}
          onChange={(e) => {
            setNickname(e.target.value)
            setMissing(null)
          }}
          aria-invalid={missing === 'nickname' || undefined}
          aria-describedby={missing === 'nickname' ? 'self-nickname-error' : undefined}
        />
        <FieldError id="self-nickname-error">{missing === 'nickname' && FORM_ERRORS.nickname}</FieldError>
        <small className="field-help">{SELF_COPY.nicknameHelp}</small>
      </label>
      <div className="invite-actions">
        <button type="submit" className="btn btn-small" aria-busy={busy || undefined}>
          {busy ? SELF_COPY.saving : flash === 'saved' ? SELF_COPY.saved : SELF_COPY.save}
        </button>
      </div>
      <FieldError tone="info">{missing === 'nochange' && FORM_ERRORS.noChange}</FieldError>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

// [로그아웃](이 기기의 모든 사이). 계정에 묶이지 않은 사이가 있으면 먼저 경고한다:
// [계정에 묶고 로그아웃] / [그 사이는 이 기기에 남기고 로그아웃]. 묶이지 않은 사이의 토큰은 말없이 지우지 않는다.
// token: 계정에 묶인 사이의 토큰(다른 사이를 묶을 때 씀). 옵션의 나가기 칸과 우편함의 계정 창이 함께 쓴다.
export function LogoutControl({ token, onLeft }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [unlinked, setUnlinked] = useState(null) // 로그아웃 경고: 계정에 묶이지 않은 사이들

  // 계정에 묶인 사이만 이 기기에서 로그아웃한다
  async function logoutLinked(list, extra) {
    const linked = list.filter((x) => x.linked)
    for (const x of linked) {
      await logoutDevice(x.token)
      removeToken(x.token)
    }
    const kept = list.length - linked.length
    onLeft({ message: [LEAVE_COPY.afterLogout, kept ? LEAVE_COPY.keptUnlinked(kept) : null, extra].filter(Boolean).join(' ') })
  }

  async function startLogout() {
    setBusy(true)
    setError(null)
    try {
      const list = await loadMailbox()
      const rest = list.filter((x) => !x.linked)
      if (rest.length === 0) return await logoutLinked(list)
      setUnlinked(rest)
      setBusy(false)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  async function linkAndLogout() {
    setBusy(true)
    try {
      await linkDevice(token, unlinked.map((x) => x.token))
      await logoutLinked(await loadMailbox()) // 묶지 못한 사이(상대와 같은 계정·5개 초과)는 남는다
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  async function keepAndLogout() {
    setBusy(true)
    try {
      await logoutLinked(await loadMailbox())
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <>
      <p className="field-help">{LEAVE_COPY.logoutHelp}</p>
      {!unlinked ? (
        <button type="button" className="btn btn-small" disabled={busy} onClick={startLogout}>
          {LEAVE_COPY.logout}
        </button>
      ) : (
        <div className="leave-ask">
          <p className="leave-warn">{LEAVE_COPY.unlinkedWarn(unlinked.length)}</p>
          <div className="stack">
            <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={linkAndLogout}>
              {LEAVE_COPY.linkAndLogout}
            </button>
            <button type="button" className="btn btn-small" disabled={busy} onClick={keepAndLogout}>
              {LEAVE_COPY.keepAndLogout}
            </button>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => setUnlinked(null)}>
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
    </>
  )
}
