import { useState } from 'react'
import { MAILBOX_COPY } from '../lib/messages'

const CLOSED_KEY = 'uri-multi-nudge-closed-v1' // 한 번 닫으면(또는 로그인하러 가면) 이 기기에서 다시 띄우지 않는다

function readClosed() {
  try {
    return localStorage.getItem(CLOSED_KEY) === '1'
  } catch {
    return false
  }
}

// 비회원이 두 번째 사이를 만들었을 때 한 번: "사이가 늘었어요. 계정에 묶어 두면 잃어버리지 않아요"
// 기존 로그인 유도와 같은 모양(login-nudge)을 쓴다.
export default function MultiNudge({ onLogin }) {
  const [closed, setClosed] = useState(readClosed)
  if (closed) return null

  function close() {
    try {
      localStorage.setItem(CLOSED_KEY, '1')
    } catch {
      // 저장할 수 없으면 이번 방문 동안만 닫힘
    }
    setClosed(true)
  }

  return (
    <div className="login-nudge" role="status">
      <p>{MAILBOX_COPY.nudge}</p>
      <div className="login-nudge-actions">
        <button
          type="button"
          className="btn btn-small btn-primary"
          onClick={() => {
            close()
            onLogin()
          }}
        >
          {MAILBOX_COPY.nudgeLogin}
        </button>
        <button type="button" className="btn-ghost" onClick={close}>
          {MAILBOX_COPY.nudgeClose}
        </button>
      </div>
    </div>
  )
}
