import { OTHER, TEXT_MAX, NOTE_MAX, isAnswerValid } from '../lib/answer'

export default function AnswerForm({ question, draft, onChange, onSubmit, submitting = false }) {
  const valid = isAnswerValid(question, draft)
  const set = (patch) => onChange({ ...draft, ...patch })

  function handleSubmit(e) {
    e.preventDefault()
    if (valid && !submitting) onSubmit()
  }

  let hint = '보기를 하나 고르면 제출할 수 있어요.'
  if (question.type === 'text') hint = '한 줄이라도 적으면 제출할 수 있어요.'
  else if (draft.choiceId === OTHER) hint = '‘직접 쓸게요’를 골랐다면 답을 적어 주세요.'

  return (
    <form className="answer-form" onSubmit={handleSubmit}>
      {question.type === 'text' ? (
        <label className="field">
          <span className="field-label">나의 답</span>
          <textarea
            rows={5}
            maxLength={TEXT_MAX}
            value={draft.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="떠오르는 대로 편하게 적어 주세요"
          />
          <span className="count">
            {draft.text.length}/{TEXT_MAX}
          </span>
        </label>
      ) : (
        <>
          <fieldset className="choices">
            <legend className="field-label">하나를 골라 주세요</legend>
            {[...question.choices, { id: OTHER, label: '직접 쓸게요' }].map((c) => (
              <label
                key={c.id}
                className={`choice${draft.choiceId === c.id ? ' is-selected' : ''}${c.id === OTHER ? ' choice-other' : ''}`}
              >
                <input
                  type="radio"
                  name="choice"
                  value={c.id}
                  checked={draft.choiceId === c.id}
                  onChange={() => set({ choiceId: c.id })}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </fieldset>

          {draft.choiceId === OTHER && (
            <label className="field">
              <span className="field-label">
                어떤 답인지 적어 주세요 <em className="req">필수</em>
              </span>
              <input
                type="text"
                maxLength={NOTE_MAX}
                value={draft.otherText}
                onChange={(e) => set({ otherText: e.target.value })}
                placeholder="원하는 답을 직접 적어 주세요"
                autoFocus
              />
            </label>
          )}

          {question.allowNote && draft.choiceId && (
            <label className="field">
              <span className="field-label">
                덧붙이고 싶은 말 <em className="opt">선택</em>
              </span>
              <textarea
                rows={2}
                maxLength={NOTE_MAX}
                value={draft.note}
                onChange={(e) => set({ note: e.target.value })}
                placeholder="고른 이유나 하고 싶은 말이 있다면"
              />
            </label>
          )}
        </>
      )}

      <button type="submit" className="btn btn-primary" disabled={!valid || submitting}>
        {submitting ? '보내는 중…' : '▶ 답장 보내기'}
      </button>
      {!valid && <p className="hint">{hint}</p>}
    </form>
  )
}
