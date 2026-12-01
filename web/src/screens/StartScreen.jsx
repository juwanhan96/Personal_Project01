import { useState } from 'react'
import { copyText, groupCode } from '../lib/share'
import { INVITE_COPY, LEAVE_COPY, RETURN_COPY, START_COPY } from '../lib/messages'
import StartEnvelope from '../components/pixel/StartEnvelope'

// 시작 화면(사이가 하나도 없는 기기). 가운데 픽셀 봉투에서 엽서가 올라오는 연출(한 번),
// 아래에 소개 문구와 버튼. 버튼은 연출과 상관없이 바로 누를 수 있다.
// message: 로그인 결과·나가기 안내. keyCode: [그냥 나가기] 뒤에 작게 보여 주는 내 열쇠 코드
export default function StartScreen({ onCreate, onJoin, onReturn, message, keyCode }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    if (!(await copyText(keyCode))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="start">
      <h1 className="sr-only">사이 Sai</h1>
      <StartEnvelope />
      <p className="start-lead">
        {START_COPY.line1}
        <br />
        {START_COPY.line2}
      </p>
      <p className="start-sub">{START_COPY.sub}</p>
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
      <div className="start-actions">
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          {START_COPY.create}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onJoin}>
          {START_COPY.join}
        </button>
        {/* 다시 초대 코드 · 열쇠 코드 · 로그인해 둔 계정으로 쓰던 사이 불러오기 */}
        <button type="button" className="start-restore" onClick={onReturn}>
          {RETURN_COPY.link}
        </button>
      </div>
    </div>
  )
}
