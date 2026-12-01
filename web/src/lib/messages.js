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

// ───────────── 공간과 옵션 ─────────────

export const RELATION_CHOICES = [
  { value: 'couple', label: '커플', desc: '연애 중이거나 결혼을 준비하고 있어요' },
  { value: 'married', label: '부부', desc: '함께 살아가고 있어요' },
  { value: 'parent_child', label: '부모와 자녀', desc: '부모님과 성인 자녀가 함께해요' },
]

export const FAITH_CHOICES = [
  { value: 'none', label: '신앙 질문은 빼 주세요' },
  { value: 'both', label: '둘 다 신앙이 있어요' },
  { value: 'one_side', label: '한 사람만 신앙이 있어요' },
]

export const CHURCH_CHOICES = [
  { value: false, label: '같은 교회에 다녀요' },
  { value: true, label: '다른 교회에 다녀요' },
]

export const KIDS_CHOICES = [
  { value: false, label: '아직 자녀가 없어요' },
  { value: true, label: '자녀가 있어요' },
]

export const OPTION_COPY = {
  faithQuestion: '신앙 이야기도 함께 나눠 볼까요?',
  faithHelp: '고르면 교회와 신앙생활 질문이 섞여 나와요. 나중에 언제든 바꿀 수 있어요.',
  churchQuestion: '다니는 교회는요?',
  kidsQuestion: '자녀가 있나요?',
  adultLabel: '자녀가 만 19세 이상이에요',
  adultHelp: '부모와 자녀 질문은 성인 자녀를 기준으로 쓰여 있어요.',
  weddingLabel: '결혼을 준비하고 있어요',
  weddingHelp: '상대도 함께 켜야 결혼 이야기가 섞여 나와요. 상대에게는 “함께 켤까요?”로 물어봐요.',
  changedLater: '바꾼 옵션은 다음 카드부터 적용되고, 상대에게도 알려 드려요.',
}

// 결혼 준비 중 옵션의 상태별 안내 (옵션 화면)
export function weddingStatus(options, partnerName) {
  if (options.wedding) return { text: '결혼 이야기가 함께 켜져 있어요.', action: 'off', button: '끄기' }
  if (options.weddingRequest === 'me')
    return { text: `${partnerName ?? '상대'}님이 함께 켜기를 기다리고 있어요.`, action: 'off', button: '요청 거두기' }
  if (options.weddingRequest === 'partner')
    return { text: `${partnerName}님이 결혼 이야기를 함께 켜자고 했어요.`, action: 'on', button: '함께 켜기', second: '지금은 넘기기' }
  return { text: OPTION_COPY.weddingHelp, action: 'on', button: '함께 켜자고 물어보기' }
}

const OPTION_NAMES = {
  faith: ['신앙 질문', (v) => FAITH_CHOICES.find((c) => c.value === v)?.label],
  diffChurch: ['교회', (v) => CHURCH_CHOICES.find((c) => c.value === Boolean(v))?.label],
  kids: ['자녀', (v) => KIDS_CHOICES.find((c) => c.value === Boolean(v))?.label],
}

// 상대가 한 일을 알리는 문구. 결혼 준비 중 요청은 따로 묻는 카드로 보여 주므로 여기서는 null.
export function noticeText(notice, partnerName) {
  const p = `${partnerName}님`
  switch (notice.type) {
    case 'partner_joined':
      return `${p}이 들어왔어요. 이제 함께 카드를 열 수 있어요.`
    case 'option_changed': {
      const [name, label] = OPTION_NAMES[notice.payload?.option] ?? []
      if (!name) return null
      return `${p}이 옵션을 바꿨어요 · ${name}: ${label(notice.payload.value)}. 다음 카드부터 적용돼요.`
    }
    case 'wedding_on':
      return '결혼 이야기가 함께 켜졌어요. 다음 카드부터 섞여 나와요.'
    case 'wedding_off':
      return `${p}이 결혼 이야기를 껐어요. 다음 카드부터 나오지 않아요.`
    default:
      return null
  }
}

export const INVITE_COPY = {
  title: '공간이 만들어졌어요',
  help: '상대에게 초대 코드를 알려 주세요. 코드를 입력하면 같은 공간에 들어와요.',
  waiting: '상대를 기다리고 있어요',
  shareText: (code) => `'우리 사이에'에서 질문 카드로 이야기 나눠요. 초대 코드: ${code}`,
  copied: '복사했어요',
}
