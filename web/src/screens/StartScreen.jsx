import { useState } from 'react'
import { copyText, groupCode } from '../lib/share'
import { INVITE_COPY, LEAVE_COPY, MAILBOX_COPY, RETURN_COPY } from '../lib/messages'

// message: 로그인 결과·나가기 안내. keyCode: [그냥 나가기] 뒤에 작게 보여 주는 내 열쇠 코드
// onBack: 이미 사이가 있는 기기에서 [+ 새 사이 만들기]로 왔을 때 돌아가기
export default function StartScreen({ onCreate, onJoin, onReturn, message, keyCode, onBack }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    if (!(await copyText(keyCode))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="start">
      {onBack && (
        <button type="button" className="link-back" onClick={onBack}>
          {MAILBOX_COPY.back}
        </button>
      )}
      <div className="start-card">
        <span className="back-heart">♥</span>
        <h1 className="start-title">사이</h1>
        <p className="start-en">Sai</p>
        <p className="start-sub">
          질문 카드 한 장으로
          <br />
          평소 꺼내기 어려운 이야기를 나눠요
        </p>
      </div>
      {message && (
        <div className="notice start-message" role="status">
          <p>{message}</p>
          {keyCode && (
            <p className="start-key">
              {LEAVE_COPY.keyLine} <b>{groupCode(keyCode)}</b>
              <button type="button" className="btn btn-small" onClick={copy}>
                {copied ? INVITE_COPY.copied : '복사'}
              </button>
            </p>
          )}
        </div>
      )}
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          새 공간 만들기
        </button>
        <button type="button" className="btn btn-secondary" onClick={onJoin}>
          초대 코드로 들어가기
        </button>
        <p className="hint">가입 없이 닉네임만으로 시작할 수 있어요.</p>
        {/* 다시 초대 코드 · 열쇠 코드 · 로그인해 둔 계정으로 쓰던 공간에 돌아가기 */}
        <button type="button" className="link-back restore-link" onClick={onReturn}>
          {RETURN_COPY.link} →
        </button>
      </div>
    </div>
  )
}
