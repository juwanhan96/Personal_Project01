// 둥근 보기 목록 하나에서 하나 고르기. 답 입력의 보기와 같은 모양을 쓴다.
export default function ChoiceGroup({ name, legend, help, options, value, onChange, disabled = false }) {
  return (
    <fieldset className="choices" disabled={disabled}>
      {legend && <legend className="field-label">{legend}</legend>}
      {help && <p className="field-help">{help}</p>}
      {options.map((o) => (
        <label key={String(o.value)} className={`choice${value === o.value ? ' is-selected' : ''}`}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>
            {o.label}
            {o.desc && <small className="choice-desc">{o.desc}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
