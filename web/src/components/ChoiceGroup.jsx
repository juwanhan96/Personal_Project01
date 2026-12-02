import FieldError from './FieldError'

// 둥근 보기 목록 하나에서 하나 고르기. 답 입력의 보기와 같은 모양을 쓴다.
// error: 빠졌을 때 목록 아래 안내, firstRef: 안내와 함께 포커스를 옮길 첫 보기
export default function ChoiceGroup({ name, legend, help, options, value, onChange, disabled = false, error, firstRef }) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <fieldset className="choices" disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={errorId}>
      {legend && <legend className="field-label">{legend}</legend>}
      {help && <p className="field-help">{help}</p>}
      {options.map((o, i) => (
        <label key={String(o.value)} className={`choice${value === o.value ? ' is-selected' : ''}`}>
          <input ref={i === 0 ? firstRef : undefined} type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>
            {o.label}
            {o.desc && <small className="choice-desc">{o.desc}</small>}
          </span>
        </label>
      ))}
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  )
}
