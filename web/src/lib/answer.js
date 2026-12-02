// '직접 쓸게요' 보기의 id. 질문 데이터에는 없고 화면에서 맨 끝에 붙인다.
export const OTHER = '__other'
export const TEXT_MAX = 500
export const NOTE_MAX = 200

export function emptyDraft() {
  return { text: '', choiceId: null, otherText: '', note: '' }
}

// 보내기 전에 빠진 칸: 'text'(주관식 빈 칸) | 'choice'(보기 안 고름) | 'other'(직접 쓸게요인데 빈 칸) | null
export function answerMissing(question, draft) {
  if (question.type === 'text') return draft.text.trim() ? null : 'text'
  if (!draft.choiceId) return 'choice'
  if (draft.choiceId === OTHER && !draft.otherText.trim()) return 'other'
  return null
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
