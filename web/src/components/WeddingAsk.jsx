// 결혼 이야기 "함께 켤까요?" 묻기. 답해야 하는 질문이라 저절로 사라지는 알림 띠가 아니라 카드로 남긴다.
export default function WeddingAsk({ partnerName, onAnswer, busy }) {
  return (
    <div className="notice-card notice-ask">
      <p>
        {partnerName}님이 결혼 이야기를 함께 켜자고 했어요. 함께 켤까요?
        <small className="choice-desc">켜면 다음 엽서부터 결혼 준비 질문이 섞여 나와요. 언제든 끌 수 있어요.</small>
      </p>
      <div className="invite-actions">
        <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => onAnswer(true)}>
          함께 켜기
        </button>
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => onAnswer(false)}>
          지금은 넘기기
        </button>
      </div>
    </div>
  )
}
