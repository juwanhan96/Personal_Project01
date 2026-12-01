import { useState } from 'react'
import LoginButtons from '../components/LoginButtons'
import { startRestore } from '../lib/account'
import { ACCOUNT_COPY } from '../lib/messages'

export default function StartScreen({ onCreate, onJoin, message }) {
  const [restoring, setRestoring] = useState(false)
  return (
    <div className="start">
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
        <p className="notice start-message" role="status">
          {message}
        </p>
      )}
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={onCreate}>
          새 공간 만들기
        </button>
        <button type="button" className="btn btn-secondary" onClick={onJoin}>
          초대 코드로 들어가기
        </button>
        <p className="hint">가입 없이 닉네임만으로 시작할 수 있어요.</p>
        {/* 12단계: 다른 기기에서 로그인해 쓰던 공간 불러오기 */}
        {restoring ? (
          <div className="restore-box">
            <p className="field-help">{ACCOUNT_COPY.restoreHelp}</p>
            <LoginButtons onPick={startRestore} />
          </div>
        ) : (
          <button type="button" className="link-back restore-link" onClick={() => setRestoring(true)}>
            {ACCOUNT_COPY.restoreTitle} →
          </button>
        )}
      </div>
    </div>
  )
}
