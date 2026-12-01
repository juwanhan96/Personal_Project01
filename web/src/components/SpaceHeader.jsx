import { RELATIONS } from '../lib/labels'

export default function SpaceHeader({ me, partner, relation, onOptions }) {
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
      <button type="button" className="btn-ghost" onClick={onOptions}>
        옵션
      </button>
    </header>
  )
}
