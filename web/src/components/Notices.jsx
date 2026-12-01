import { noticeText } from '../lib/messages'

// 상대가 한 일 알림 + 결혼 이야기 "함께 켤까요?" 묻기
export default function Notices({ me, dismissed, onDismiss, onWedding, busy }) {
  const partnerName = me.partner?.nickname
  const asking = me.space.options.weddingRequest === 'partner'
  const items = me.notices
    .filter((n) => !dismissed.includes(n.id))
    .map((n) => ({ id: n.id, text: noticeText(n, partnerName) }))
    .filter((n) => n.text)

  if (!asking && items.length === 0) return null

  return (
    <div className="notices">
      {asking && (
        <div className="notice-card notice-ask">
          <p>
            {partnerName}님이 결혼 이야기를 함께 켜자고 했어요. 함께 켤까요?
            <small className="choice-desc">켜면 다음 카드부터 결혼 준비 질문이 섞여 나와요. 언제든 끌 수 있어요.</small>
          </p>
          <div className="invite-actions">
            <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => onWedding(true)}>
              함께 켜기
            </button>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => onWedding(false)}>
              지금은 넘기기
            </button>
          </div>
        </div>
      )}
      {items.map((n) => (
        <div key={n.id} className="notice-card">
          <p>{n.text}</p>
          <button type="button" className="notice-close" aria-label="알림 닫기" onClick={() => onDismiss(n.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
