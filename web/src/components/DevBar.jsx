import { RELATIONS } from '../lib/labels'

const VIEWERS = [
  ['me', '나'],
  ['partner', '상대'],
]

// 테스트용 임시 막대. 서버의 개발 도구(/api/dev, 로컬 DEV_TOOLS=1)를 쓴다.
// 7단계(상대 연결)가 생기면 지운다.
export default function DevBar({ viewer, onViewer, marks, relation, onRelation, level, onLevel, qtype, onQtype, onNewCard, cardInfo, busy }) {
  return (
    <div className="devbar">
      <div className="devbar-row">
        <span className="devbar-label">임시 · 보는 사람</span>
        <div className="seg">
          {VIEWERS.map(([id, label]) => (
            <button key={id} type="button" className={viewer === id ? 'on' : ''} onClick={() => onViewer(id)}>
              {label}
              {marks[id] ? ' ✓' : ''}
            </button>
          ))}
        </div>
        <span className="devbar-health">{busy ? '…' : ''}</span>
      </div>
      <details className="devbar-more">
        <summary>테스트 설정</summary>
        <div className="devbar-row">
          <select aria-label="관계" value={relation} onChange={(e) => onRelation(e.target.value)}>
            {Object.entries(RELATIONS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select aria-label="단계" value={level} onChange={(e) => onLevel(Number(e.target.value))}>
            {[1, 2, 3].map((l) => (
              <option key={l} value={l}>
                {l}단계
              </option>
            ))}
          </select>
          <select aria-label="형식" value={qtype} onChange={(e) => onQtype(e.target.value)}>
            <option value="all">전체</option>
            <option value="text">주관식</option>
            <option value="choice">선택형</option>
          </select>
          <button type="button" onClick={onNewCard}>
            새 카드
          </button>
        </div>
        <p className="devbar-id">{cardInfo}</p>
      </details>
    </div>
  )
}
