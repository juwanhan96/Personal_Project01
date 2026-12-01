import { RELATIONS } from '../lib/labels'
import NoticeBell from './NoticeBell'

// onLogin이 있으면(비회원) '기록·옵션' 옆에 작은 [로그인]. 로그인 화면으로 가는 서비스 버튼이라 서비스 색을 쓴다.
export default function SpaceHeader({ me, partner, relation, onOptions, onRecords, recordsOn, notices, unseen, onLogin }) {
  return (
    <header className="space-header">
      <p className="space-names">
        <span className="space-me">{me.nickname}</span>
        <span className="space-heart" aria-hidden>
          ♥
        </span>
        <span className={partner ? 'space-partner' : 'space-partner is-empty'}>{partner?.nickname ?? '기다리는 중'}</span>
        <span className="chip space-relation">{RELATIONS[relation]}</span>
      </p>
      <div className="space-actions">
        <NoticeBell items={notices} unseen={unseen} />
        <button type="button" className={`btn-ghost${recordsOn ? ' is-on' : ''}`} onClick={onRecords} aria-pressed={recordsOn}>
          기록
        </button>
        <button type="button" className="btn-ghost" onClick={onOptions}>
          옵션
        </button>
        {onLogin && (
          <button type="button" className="btn-header-login" onClick={onLogin}>
            로그인
          </button>
        )}
      </div>
    </header>
  )
}
