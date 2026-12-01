// 답 검사. 화면에서도 같은 규칙으로 버튼을 끄지만, 최종 판단은 여기서 한다.
export const OTHER = '__other'
export const TEXT_MAX = 500
export const NOTE_MAX = 200

const str = (v) => (typeof v === 'string' ? v.trim() : '')

// question: { type, choices?, allowOther?, allowNote? } (속마음 카드는 type 'text')
// 성공: { ok: true, value: { choiceId, text, otherText, note } }
// 실패: { ok: false, message }
export function validateAnswer(question, body) {
  if (question.type === 'text') {
    const text = str(body.text)
    if (!text) return { ok: false, message: '답을 한 줄이라도 적어 주세요.' }
    if (text.length > TEXT_MAX) return { ok: false, message: `답은 ${TEXT_MAX}자까지 쓸 수 있어요.` }
    return { ok: true, value: { choiceId: null, text, otherText: null, note: null } }
  }

  const choiceId = str(body.choiceId)
  const isOther = choiceId === OTHER && question.allowOther !== false
  if (!isOther && !question.choices.some((c) => c.id === choiceId)) {
    return { ok: false, message: '보기를 하나 골라 주세요.' }
  }
  const otherText = isOther ? str(body.otherText) : ''
  if (isOther && !otherText) return { ok: false, message: '‘직접 쓸게요’를 골랐다면 답을 적어 주세요.' }
  if (otherText.length > NOTE_MAX) return { ok: false, message: `직접 쓰는 답은 ${NOTE_MAX}자까지예요.` }
  const note = question.allowNote !== false ? str(body.note) : ''
  if (note.length > NOTE_MAX) return { ok: false, message: `덧붙이는 말은 ${NOTE_MAX}자까지예요.` }
  return { ok: true, value: { choiceId, text: null, otherText: otherText || null, note: note || null } }
}
