import { OTHER } from '../lib/answer'
import { RECORD_COPY } from '../lib/messages'

// 답 내용만(말풍선·기록이 함께 쓴다).
// purged: 30일이 지나 직접 쓴 글이 지워진 답. 고른 보기(선택형)는 남아 있으면 그대로 보여 준다.
export function AnswerBody({ question, answer, purged = false }) {
  const isOther = answer.choiceId === OTHER
  const choiceLabel = question.type === 'choice' && !isOther ? question.choices.find((c) => c.id === answer.choiceId)?.label : null
  if (purged) {
    return (
      <>
        {choiceLabel && <p className="answer-choice">{choiceLabel}</p>}
        <p className="answer-purged">{RECORD_COPY.purged}</p>
      </>
    )
  }
  if (question.type === 'text') return <p className="answer-text">{answer.text}</p>
  return (
    <>
      <p className="answer-choice">
        {isOther ? answer.otherText : choiceLabel}
        {isOther && <span className="chip chip-small">직접 씀</span>}
      </p>
      {answer.note && <p className="answer-note">“{answer.note}”</p>}
    </>
  )
}

export default function AnswerView({ question, answer, title, tone = 'me', purged = false }) {
  return (
    <div className={`answer-view tone-${tone}`}>
      <p className="answer-title">{title}</p>
      <AnswerBody question={question} answer={answer} purged={purged} />
    </div>
  )
}
