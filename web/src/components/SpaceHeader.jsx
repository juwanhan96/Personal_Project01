import { RELATIONS } from '../lib/labels'
import NoticeBell from './NoticeBell'

export default function SpaceHeader({ me, partner, relation, onOptions, onRecords, recordsOn, notices, unseen }) {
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
      </div>
    </header>
  )
}
