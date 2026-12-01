import { OTHER } from '../lib/answer'
import { RECORD_COPY } from '../lib/messages'

// purged: 30일이 지나 직접 쓴 글이 지워진 답. 고른 보기(선택형)는 남아 있으면 그대로 보여 준다.
export default function AnswerView({ question, answer, title, tone = 'me', purged = false }) {
  const isOther = answer.choiceId === OTHER
  const choiceLabel = question.type === 'choice' && !isOther ? question.choices.find((c) => c.id === answer.choiceId)?.label : null
  return (
    <div className={`answer-view tone-${tone}`}>
      <p className="answer-title">{title}</p>
      {purged ? (
        <>
          {choiceLabel && <p className="answer-choice">{choiceLabel}</p>}
          <p className="answer-purged">{RECORD_COPY.purged}</p>
        </>
      ) : question.type === 'text' ? (
        <p className="answer-text">{answer.text}</p>
      ) : (
        <>
          <p className="answer-choice">
            {isOther ? answer.otherText : choiceLabel}
            {isOther && <span className="chip chip-small">직접 씀</span>}
          </p>
          {answer.note && <p className="answer-note">“{answer.note}”</p>}
        </>
      )}
    </div>
  )
}
