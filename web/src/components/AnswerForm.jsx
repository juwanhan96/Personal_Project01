import { useRef, useState } from 'react'
import { OTHER, TEXT_MAX, NOTE_MAX, answerMissing } from '../lib/answer'
import { FORM_ERRORS } from '../lib/messages'
import FieldError from './FieldError'

// [▶ 답장 보내기]는 항상 누를 수 있다(devlog 20). 빠진 값이 있으면 그 칸 아래 안내 + 포커스, 고치면 바로 사라짐.
// 보내는 중에는 글자만 "보내는 중…"(submitting이면 다시 보내지 않음)

export default function AnswerForm({ question, draft, onChange, onSubmit, submitting = false }) {
  const [missing, setMissing] = useState(null) // 'text' | 'choice' | 'other'
  const textRef = useRef(null)
  const choiceRef = useRef(null)
  const otherRef = useRef(null)
  const set = (patch) => {
    onChange({ ...draft, ...patch })
    setMissing(null)
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    const miss = answerMissing(question, draft)
    if (miss) {
      setMissing(miss)
      const refs = { text: textRef, choice: choiceRef, other: otherRef }
      refs[miss].current?.focus()
      return
    }
    onSubmit()
  }

  const invalid = (key) => ({
    'aria-invalid': missing === key || undefined,
    'aria-describedby': missing === key ? `answer-${key}-error` : undefined,
  })

  return (
    <form className="answer-form" onSubmit={handleSubmit}>
      {question.type === 'text' ? (
        <label className="field">
          <span className="field-label">나의 답</span>
          <textarea
            ref={textRef}
            rows={5}
            maxLength={TEXT_MAX}
            value={draft.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="떠오르는 대로 편하게 적어 주세요"
            {...invalid('text')}
          />
          <span className="count">
            {draft.text.length}/{TEXT_MAX}
          </span>
          <FieldError id="answer-text-error">{missing === 'text' && FORM_ERRORS.answerText}</FieldError>
        </label>
      ) : (
        <>
          <fieldset className="choices" {...invalid('choice')}>
            <legend className="field-label">하나를 골라 주세요</legend>
            {[...question.choices, { id: OTHER, label: '직접 쓸게요' }].map((c, i) => (
              <label
                key={c.id}
                className={`choice${draft.choiceId === c.id ? ' is-selected' : ''}${c.id === OTHER ? ' choice-other' : ''}`}
              >
                <input
                  ref={i === 0 ? choiceRef : undefined}
                  type="radio"
                  name="choice"
                  value={c.id}
                  checked={draft.choiceId === c.id}
                  onChange={() => set({ choiceId: c.id })}
                />
                <span>{c.label}</span>
              </label>
            ))}
            <FieldError id="answer-choice-error">{missing === 'choice' && FORM_ERRORS.answerChoice}</FieldError>
          </fieldset>

          {draft.choiceId === OTHER && (
            <label className="field">
              <span className="field-label">
                어떤 답인지 적어 주세요 <em className="req">필수</em>
              </span>
              <input
                ref={otherRef}
                type="text"
                maxLength={NOTE_MAX}
                value={draft.otherText}
                onChange={(e) => set({ otherText: e.target.value })}
                placeholder="원하는 답을 직접 적어 주세요"
                autoFocus
                {...invalid('other')}
              />
              <FieldError id="answer-other-error">{missing === 'other' && FORM_ERRORS.answerText}</FieldError>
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

      <button type="submit" className="btn btn-primary" aria-busy={submitting || undefined}>
        {submitting ? '보내는 중…' : '▶ 답장 보내기'}
      </button>
    </form>
  )
}
