import { DEPTH_COPY } from '../lib/messages'

// "다음엔 어떤 이야기를 나눠볼까요?" 내 선택만 보인다. 고르지 않으면 서버가 '지금 정도로'로 본다.
// children: 같은 영역 아래에 붙는 '다음 대화에 남기기'(속마음)
export default function DepthPicker({ value, onChange, disabled, children }) {
  return (
    <div className="depth">
      <p className="depth-title">{DEPTH_COPY.title}</p>
      <div className="depth-options" role="radiogroup" aria-label={DEPTH_COPY.title}>
        {DEPTH_COPY.choices.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={value === c.value}
            className={`depth-option${value === c.value ? ' is-selected' : ''}`}
            disabled={disabled}
            onClick={() => onChange(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="hint">{DEPTH_COPY.help}</p>
      {children}
    </div>
  )
}
