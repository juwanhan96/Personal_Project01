import { NEXT_COPY } from '../lib/messages'

// [다음 카드 열기] 또는 "오늘은 여기까지". 서버가 준 day 정보로만 판단한다.
export default function NextCard({ day, onOpen, busy, note }) {
  if (day.canOpenNext) {
    return (
      <div className="stack next-card">
        {note && <p className="hint">{note}</p>}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onOpen}>
          {NEXT_COPY.open}
        </button>
      </div>
    )
  }
  if (day.count >= day.limit) {
    return (
      <div className="stack next-card">
        <p className="notice">{NEXT_COPY.doneForToday}</p>
      </div>
    )
  }
  return null
}
