import { NEXT_COPY } from '../lib/messages'
import DepthPicker from './DepthPicker'

// 카드를 마친 뒤 '다음 카드' 자리. 서버가 준 follow 값 하나로만 그려서 두 사람 화면이 같게 보인다.
// - can_open  : 깊이 고르기 + 다음 대화에 남기기(heartBox) + [다음 카드 열기]
// - opened    : "OO님이 다음 카드를 열었어요 [보러 가기]" + 남기기(쓰던 글은 그다음 카드로)
// - done_today: "오늘 카드는 여기까지예요…" + [조금 더 이야기 나눠 볼까요?](보너스, 남은 만큼) + 남기기
// - waiting   : 아무것도 그리지 않는다(아직 두 사람이 다 답하지 않음)
// 비활성 버튼은 보여 주지 않는다.
export default function NextCard({ follow, showDepth, depth, onDepth, onOpen, onBonus, onGo, busy, note, heartBox }) {
  if (!follow || follow.state === 'waiting') return null

  if (follow.state === 'opened') {
    return (
      <div className="next-slot">
        <div className="next-opened">
          <p>{NEXT_COPY.opened(follow)}</p>
          <button type="button" className="btn btn-small btn-primary" onClick={onGo}>
            {NEXT_COPY.goNew}
          </button>
        </div>
        {heartBox}
      </div>
    )
  }

  if (follow.state === 'done_today') {
    return (
      <div className="next-slot">
        <p className="notice">{NEXT_COPY.doneForToday}</p>
        {/* 보너스 카드: 하루 2장까지, 누구나 누를 수 있고 두 사람에게 같은 카드 */}
        {follow.bonusLeft > 0 && (
          <>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={onBonus}>
              {busy ? '여는 중…' : NEXT_COPY.bonus}
            </button>
            <p className="hint">{NEXT_COPY.bonusHelp}</p>
          </>
        )}
        {heartBox}
      </div>
    )
  }

  return (
    <div className="next-slot">
      {showDepth ? (
        <DepthPicker value={depth} onChange={onDepth} disabled={busy}>
          {heartBox}
        </DepthPicker>
      ) : (
        heartBox
      )}
      {note && <p className="hint">{note}</p>}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={onOpen}>
        {busy ? '여는 중…' : NEXT_COPY.open}
      </button>
    </div>
  )
}
