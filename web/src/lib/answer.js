// '직접 쓸게요' 보기의 id. 질문 데이터에는 없고 화면에서 맨 끝에 붙인다.
export const OTHER = '__other'
export const TEXT_MAX = 500
export const NOTE_MAX = 200

export function emptyDraft() {
  return { text: '', choiceId: null, otherText: '', note: '' }
}

export function isAnswerValid(question, draft) {
  if (question.type === 'text') return draft.text.trim().length > 0
  if (!draft.choiceId) return false
  if (draft.choiceId === OTHER) return draft.otherText.trim().length > 0
  return true
}

// 제출할 때 필요한 값만 남긴다.
export function toAnswer(question, draft) {
  if (question.type === 'text') return { text: draft.text.trim() }
  return {
    choiceId: draft.choiceId,
    otherText: draft.choiceId === OTHER ? draft.otherText.trim() : '',
    note: draft.note.trim(),
  }
}
