import { OTHER } from './answer.js'

// 화면 안내 문구를 모아 두는 곳.
// 원칙: 답이 같거나 다른 것을 평가하지 않는다("괜찮아요", "통했어요" 같은 말 쓰지 않기).
//       다음 대화로 이어지는 질문만 건넨다.

export const REVEAL_HINTS = {
  sameChoice: '둘 다 같은 걸 골랐네요. 고른 이유도 같은지 이야기해 볼까요?',
  differentChoice: '서로 다른 걸 골랐네요. 각자 고른 이유를 들어 볼까요?',
  openEnded: '서로의 답에서 더 궁금한 점을 하나 물어봐 주세요.',
}

// 답 공개 화면 아래 문구.
// - 주관식(속마음 카드 포함)이거나 한 명이라도 '직접 쓸게요'를 골랐으면 openEnded
// - 선택형은 고른 보기(choiceId)만 비교한다. 덧붙인 의견(note)은 비교하지 않는다.
export function revealHint(question, mine, theirs) {
  if (question.type !== 'choice') return REVEAL_HINTS.openEnded
  if (mine.choiceId === OTHER || theirs.choiceId === OTHER) return REVEAL_HINTS.openEnded
  return mine.choiceId === theirs.choiceId ? REVEAL_HINTS.sameChoice : REVEAL_HINTS.differentChoice
}
