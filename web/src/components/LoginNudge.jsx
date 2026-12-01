import { useState } from 'react'
import { startLink } from '../lib/account'
import { useProviders } from '../lib/useProviders'
import { LOGIN_COPY } from '../lib/messages'
import { ProviderButton } from './LoginButtons'

const CLOSED_KEY = 'uri-login-nudge-closed-v1' // [닫기]를 누르면 이 기기에서는 다시 띄우지 않는다

function readClosed() {
  try {
    return localStorage.getItem(CLOSED_KEY) === '1'
  } catch {
    return false
  }
}

// 카드 아래 작은 로그인 유도(비회원에게만). 카카오가 켜져 있을 때만 보인다.
export default function LoginNudge({ token }) {
  const providers = useProviders()
  const [closed, setClosed] = useState(readClosed)
  const [busy, setBusy] = useState(false)
  if (closed || !providers?.includes('kakao')) return null

  function close() {
    try {
      localStorage.setItem(CLOSED_KEY, '1')
    } catch {
      // 저장할 수 없으면 이번 방문 동안만 닫힘
    }
    setClosed(true)
  }

  async function go() {
    setBusy(true)
    try {
      await startLink(token, 'kakao')
    } catch {
      setBusy(false)
    }
  }

  return (
    <div className="login-nudge">
      <p>{LOGIN_COPY.nudge}</p>
      <div className="login-nudge-actions">
        <ProviderButton provider="kakao" small label={LOGIN_COPY.nudgeButton} disabled={busy} onClick={go} />
        <button type="button" className="btn-ghost" onClick={close}>
          {LOGIN_COPY.nudgeClose}
        </button>
      </div>
    </div>
  )
}
