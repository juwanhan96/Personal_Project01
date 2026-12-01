// 제출 여부만 보여준다. 상대 답의 내용은 여기서 다루지 않는다.
export default function StatusBoard({ mine, theirs, partnerName }) {
  return (
    <ul className="status-board">
      <li className={mine ? 'done' : ''}>
        <span className="dot" />
        나 <b>{mine ? '제출 완료' : '답하는 중'}</b>
      </li>
      <li className={theirs ? 'done' : ''}>
        <span className="dot" />
        {partnerName ?? '상대'} <b>{theirs ? '제출 완료' : partnerName ? '아직 답하는 중' : '아직 들어오기 전'}</b>
      </li>
    </ul>
  )
}
