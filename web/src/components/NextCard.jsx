import { NEXT_COPY } from '../lib/messages'
import DepthPicker from './DepthPicker'

// 카드를 마친 뒤 '다음 카드' 자리. 서버가 준 follow 값 하나로만 그려서 두 사람 화면이 같게 보인다.
// - can_open  : 깊이 고르기 + [다음 카드 열기] (누구나 누를 수 있고, 누르면 내 깊이 선택이 함께 간다)
// - opened    : "OO님이 다음 카드를 열었어요 [보러 가기]" (깊이 고르기와 버튼은 사라진다)
// - done_today: "오늘 카드는 여기까지예요…"
// - waiting   : 아무것도 그리지 않는다(아직 두 사람이 다 답하지 않음)
// 비활성 버튼은 보여 주지 않는다.
export default function NextCard({ follow, showDepth, depth, onDepth, onOpen, onGo, busy, note }) {
  if (!follow || follow.state === 'waiting') return null

  if (follow.state === 'opened') {
    return (
      <div className="next-slot next-opened">
        <p>{NEXT_COPY.opened(follow)}</p>
        <button type="button" className="btn btn-small btn-primary" onClick={onGo}>
          {NEXT_COPY.goNew}
        </button>
      </div>
    )
  }

  if (follow.state === 'done_today') {
    return (
      <div className="next-slot">
        <p className="notice">{NEXT_COPY.doneForToday}</p>
      </div>
    )
  }

  return (
    <div className="next-slot">
      {showDepth && <DepthPicker value={depth} onChange={onDepth} disabled={busy} />}
      {note && <p className="hint">{note}</p>}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={onOpen}>
        {busy ? '여는 중…' : NEXT_COPY.open}
      </button>
    </div>
  )
}
