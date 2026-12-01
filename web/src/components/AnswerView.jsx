import { OTHER } from '../lib/answer'

export default function AnswerView({ question, answer, title, tone = 'me' }) {
  const isOther = answer.choiceId === OTHER
  return (
    <div className={`answer-view tone-${tone}`}>
      <p className="answer-title">{title}</p>
      {question.type === 'text' ? (
        <p className="answer-text">{answer.text}</p>
      ) : (
        <>
          <p className="answer-choice">
            {isOther ? answer.otherText : question.choices.find((c) => c.id === answer.choiceId)?.label}
            {isOther && <span className="chip chip-small">직접 씀</span>}
          </p>
          {answer.note && <p className="answer-note">“{answer.note}”</p>}
        </>
      )}
    </div>
  )
}
