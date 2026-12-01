import { RELATIONS } from '../data/questions'

const VIEWERS = [
  ['me', '나'],
  ['partner', '상대'],
]

// 테스트용 임시 막대. 7단계(상대 연결)가 생기면 지운다.
export default function DevBar({ state, dispatch, health }) {
  return (
    <div className="devbar">
      <div className="devbar-row">
        <span className="devbar-label">임시 · 보는 사람</span>
        <div className="seg">
          {VIEWERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={state.viewer === id ? 'on' : ''}
              onClick={() => dispatch({ type: 'viewer', viewer: id })}
            >
              {label}
              {state.players[id].submitted ? ' ✓' : ''}
            </button>
          ))}
        </div>
        <span className={`devbar-health ${health}`} title="API 서버 연결">
          서버 {health === 'ok' ? '●' : '○'}
        </span>
      </div>
      <details className="devbar-more">
        <summary>테스트 설정</summary>
        <div className="devbar-row">
          <select
            aria-label="관계"
            value={state.relation}
            onChange={(e) => dispatch({ type: 'config', relation: e.target.value })}
          >
            {Object.entries(RELATIONS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select
            aria-label="단계"
            value={state.level}
            onChange={(e) => dispatch({ type: 'config', level: Number(e.target.value) })}
          >
            {[1, 2, 3].map((l) => (
              <option key={l} value={l}>
                {l}단계
              </option>
            ))}
          </select>
          <select
            aria-label="형식"
            value={state.qtype}
            onChange={(e) => dispatch({ type: 'config', qtype: e.target.value })}
          >
            <option value="all">전체</option>
            <option value="text">주관식</option>
            <option value="choice">선택형</option>
          </select>
          <button type="button" onClick={() => dispatch({ type: 'newCard' })}>
            새 카드
          </button>
        </div>
        <p className="devbar-id">질문 ID: {state.questionId}</p>
      </details>
    </div>
  )
}
