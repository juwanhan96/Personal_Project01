import { RELATIONS } from '../lib/labels'
import NoticeBell from './NoticeBell'
import { MAILBOX_COPY, spaceTitle } from '../lib/messages'
import { PixelArt } from './pixel/Pixel'
import { MAILBOX } from '../lib/pixels'
import PostcardProgress from './pixel/PostcardProgress'

// 사이 안의 머리글 (16단계 여러 사이 → 17단계 엽서 콘셉트)
// - 왼쪽: 항상 보이는 [‹ 우편함](작은 픽셀 우체통 + "우편함"). 다른 사이에 새 소식이 있으면 작은 점만(어느 사이·몇 개인지는 표시하지 않음)
// - 가운데: 이 사이의 별칭(나만 보임), 없으면 "상대 닉네임 · 관계"
// - 오른쪽: 알림 · 엽서함(기록) · 옵션
// - 둘째 줄: 가운데 엽서 진행 막대 N/10(책의 한 장까지 모은 엽서, 점수·레벨 아님), 비회원이면 오른쪽 끝에 작은 [로그인]
// 첫 줄은 1fr auto 1fr로 양옆 칸 폭을 같게 해서 이름이 화면 정중앙에 온다. [로그인]까지 첫 줄에 두면
// 오른쪽이 왼쪽보다 넓어져(360px 폭에서 174px) 이름을 가운데 둘 자리가 없어서 둘째 줄로 옮겼다.
export default function SpaceHeader({ alias, partner, relation, onMailbox, otherNews, onOptions, onRecords, recordsOn, notices, unseen, onLogin, storyCount }) {
  const title = spaceTitle(alias, partner?.nickname, RELATIONS[relation])
  return (
    <header className="space-header-wrap">
      <div className="space-header">
        <button type="button" className="btn-ghost mailbox-back" onClick={onMailbox}>
          <PixelArt rows={MAILBOX} scale={2} />
          <span>{MAILBOX_COPY.headerButton}</span>
          {otherNews && <span className="news-dot" role="img" aria-label={MAILBOX_COPY.newsDot} />}
        </button>
        <p className="space-title" title={title}>
          {title}
        </p>
        <div className="space-actions">
          <NoticeBell items={notices} unseen={unseen} />
          <button type="button" className={`btn-ghost${recordsOn ? ' is-on' : ''}`} onClick={onRecords} aria-pressed={recordsOn}>
            엽서함
          </button>
          <button type="button" className="btn-ghost" onClick={onOptions}>
            옵션
          </button>
        </div>
      </div>
      <div className="space-progress">
        <PostcardProgress storyCount={storyCount} />
        {onLogin && (
          <button type="button" className="btn-header-login" onClick={onLogin}>
            로그인
          </button>
        )}
      </div>
    </header>
  )
}
