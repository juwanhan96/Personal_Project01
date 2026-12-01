import { RELATIONS } from '../lib/labels'
import NoticeBell from './NoticeBell'
import { MAILBOX_COPY, spaceTitle } from '../lib/messages'

// 사이 안의 머리글 (여러 사이, 16단계)
// - 왼쪽: 항상 보이는 [‹ 우편함]. 다른 사이에 새 카드·답장이 있으면 작은 점만(어느 사이·몇 개인지는 표시하지 않음)
// - 가운데: 이 사이의 별칭(나만 보임), 없으면 "상대 닉네임 · 관계"
// - 오른쪽: 알림 · 기록 · 옵션, 비회원이면 작은 [로그인](서비스 색)
export default function SpaceHeader({ alias, partner, relation, onMailbox, otherNews, onOptions, onRecords, recordsOn, notices, unseen, onLogin }) {
  const title = spaceTitle(alias, partner?.nickname, RELATIONS[relation])
  return (
    <header className="space-header">
      <button type="button" className="btn-ghost mailbox-back" onClick={onMailbox}>
        <span aria-hidden>‹</span> {MAILBOX_COPY.headerButton}
        {otherNews && <span className="news-dot" role="img" aria-label={MAILBOX_COPY.newsDot} />}
      </button>
      <p className="space-title" title={title}>
        {title}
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
