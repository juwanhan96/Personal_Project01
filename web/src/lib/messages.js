import { OTHER } from './answer.js'

// 화면 안내 문구를 모아 두는 곳.
// 원칙: 답이 같거나 다른 것을 평가하지 않는다("괜찮아요", "통했어요" 같은 말 쓰지 않기).
//       다음 대화로 이어지는 질문만 건넨다.

export const REVEAL_HINTS = {
  sameChoice: '둘 다 같은 걸 골랐네요. 고른 이유도 같은지 이야기해 볼까요?',
  differentChoice: '서로 다른 걸 골랐네요. 각자 고른 이유를 들어 볼까요?',
  openEnded: '서로의 답장에서 더 궁금한 점을 하나 물어봐 주세요.',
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
  changedLater: '바꾼 옵션은 다음 엽서부터 적용되고, 상대에게도 알려 드려요.',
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
  dailyLimit: ['하루 엽서 수', (v) => `${v}장`],
}
// 옵션마다 언제부터 적용되는지
const OPTION_FROM = { dailyLimit: '내일부터 적용돼요.' }

// 상대가 한 일을 알리는 문구. 결혼 준비 중 요청은 따로 묻는 카드로 보여 주므로 여기서는 null.
export function noticeText(notice, partnerName) {
  const p = `${partnerName}님`
  switch (notice.type) {
    case 'partner_joined':
      return `${p}이 들어왔어요. 이제 함께 엽서를 열 수 있어요.`
    case 'option_changed': {
      const [name, label] = OPTION_NAMES[notice.payload?.option] ?? []
      if (!name) return null
      const from = OPTION_FROM[notice.payload.option] ?? '다음 엽서부터 적용돼요.'
      return `${p}이 옵션을 바꿨어요 · ${name}: ${label(notice.payload.value)}. ${from}`
    }
    case 'wedding_on':
      return '결혼 이야기가 함께 켜졌어요. 다음 엽서부터 섞여 나와요.'
    case 'wedding_off':
      return `${p}이 결혼 이야기를 껐어요. 다음 엽서부터 나오지 않아요.`
    case 'partner_rejoined':
      return `${p}이 다시 초대 코드로 다시 들어왔어요.`
    case 'nickname_changed':
      return `${notice.payload?.from}님이 닉네임을 '${notice.payload?.to}'(으)로 바꿨어요.`
    default:
      return null
  }
}

export const INVITE_COPY = {
  title: '공간이 만들어졌어요',
  help: '상대에게 초대 코드를 알려 주세요. 코드를 입력하면 같은 공간에 들어와요.',
  waiting: '상대를 기다리고 있어요',
  shareText: (code) => `'사이'에서 질문 엽서로 이야기 나눠요. 초대 코드: ${code}`,
  copied: '복사했어요',
}

// ───────────── 깊이 조절과 다음 카드 (8단계) ─────────────

export const DEPTH_COPY = {
  title: '다음엔 어떤 이야기를 나눠볼까요?',
  choices: [
    { value: 'lighter', label: '가볍게' },
    { value: 'same', label: '지금 정도로' },
    { value: 'deeper', label: '조금 더 깊게' },
  ],
  help: '상대의 선택은 보이지 않아요. 두 사람 중 가벼운 쪽으로 이어가요.',
}

export const NEXT_COPY = {
  open: '▶ 다음 엽서 열기',
  todayCount: (count, limit) => `오늘 ${count}/${limit}장`,
  doneForToday: '오늘 엽서는 여기까지예요. 내일 새벽 4시에 새 엽서가 와요.',
  // 보너스 카드(카드 규칙 11): 답하지 않아도 불이익 없음, 하루 2장까지
  bonus: '조금 더 이야기 나눠 볼까요?',
  bonusHelp: '한 장 더는 답하지 않아도 돼요. 내일 새벽 4시에 조용히 사라져요.',
  bonusChip: '한 장 더',
  afterClosed: '다음 엽서는 조금 가벼운 이야기로 준비할게요.',
  // 이 카드 뒤에 새 카드가 열렸을 때 (누가 열었는지에 따라)
  opened: (f) =>
    f.openedBy === 'partner'
      ? `${f.partnerName ?? '상대'}님이 다음 엽서를 열었어요`
      : f.openedBy === 'auto'
        ? '새 엽서가 도착했어요'
        : '다음 엽서가 열려 있어요',
  goNew: '보러 가기',
  pendingTitle: '아직 답장할 수 있는 엽서가 있어요',
  backToToday: '← 오늘의 엽서로',
  // 상대가 들어오기 전(카드 규칙 9): 24시간과 하루 초기화가 멈춰 있다
  pausedTimer: '상대가 들어오면 24시간이 시작돼요',
  pausedHint: '상대가 들어오면 24시간이 시작돼요. 먼저 답해 둘 수 있어요.',
  dailyLimitLabel: '하루에 받을 엽서',
  dailyLimitHelp: '바꾸면 내일(새벽 4시)부터 적용돼요.',
  dailyLimitPending: (n) => `내일부터 ${n}장으로 바뀌어요.`,
}

// 지난 알림에 붙이는 "얼마 전"
export function timeAgo(then, now) {
  const m = Math.max(0, Math.floor((now - then) / 60_000))
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}시간 전`
  return `${Math.floor(h / 24)}일 전`
}

// ───────────── 속마음 카드 (9단계) ─────────────
export const HEART_COPY = {
  prompt: '다음 대화에서 나누고 싶은 이야기가 있나요?',
  leave: '다음 대화에 남기기',
  skip: '지금은 건너뛰기',
  placeholder: '궁금한 질문이나 나누고 싶은 주제를 편하게 적어 주세요',
  save: '남기기',
  saveEdit: '고치기 완료',
  saving: '남기는 중…',
  cancel: '취소',
  edit: '고치기',
  remove: '지우기',
  removeConfirm: '남긴 이야기를 지울까요?',
  pendingTitle: '다음 대화에 남긴 이야기',
  pendingHelp: '다음 엽서로 두 사람에게 열려요. 열리기 전까지 고치거나 지울 수 있어요.',
  backTitle: '내가 쓴 엽서',
  backSub: (q) => (q.author === 'me' ? '내가 남긴 이야기가 도착했어요' : `${q.authorName ?? '상대'}님이 남긴 이야기가 도착했어요`),
  author: (q) => (q.author === 'me' ? '내가 남긴 이야기' : q.author === 'partner' ? `${q.authorName ?? '상대'}님이 남긴 이야기` : null),
}

// ───────────── 답변 기록 (10단계) ─────────────
// 안내 문구는 CLAUDE.md '답변 기록'의 문장을 그대로 쓴다(바꾸지 말 것)
export const RECORD_COPY = {
  title: '엽서함',
  back: '← 오늘의 엽서로',
  notice: '로그인해서 저장하지 않은 기록은 엽서가 도착한 날부터 30일 뒤 자동으로 영구 삭제돼요. 삭제된 기록은 되돌릴 수 없어요.',
  notice2: '답변은 30일 뒤 삭제되지만, 함께 나눈 질문과 날짜, 그리고 우리의 책에 담긴 내용은 남아요.',
  storyCount: (n) => `함께 나눈 엽서 ${n}장`,
  homeLink: (n) => `함께 나눈 엽서 ${n}장 · 엽서함 보기`,
  dMinus1: '내일 사라져요 · 남기려면 저장하세요',
  purged: '답변은 30일이 지나 지워졌어요',
  partnerMissing: (name) => `${name ?? '상대'}님이 답장하지 않은 엽서예요 · 내 답장만 보여요`,
  meMissing: '내가 답장하지 않은 엽서예요',
  inProgress: '아직 두 사람이 다 답하지 않았어요',
  open: '▶ 서로의 답장 열기',
  empty: '아직 함께 나눈 엽서가 없어요.',
  mine: '내 답',
  theirs: (name) => `${name ?? '상대'}님의 답`,
}

export function formatDate(ms) {
  const d = new Date(ms + 9 * 3600_000) // 한국 시각
  const w = ['일', '월', '화', '수', '목', '금', '토'][d.getUTCDay()]
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${w})`
}

// ───────────── 간편 로그인 (12단계) ─────────────
export const ACCOUNT_COPY = {
  guestNotice: '다른 기기에서도 보려면 로그인하세요.', // CLAUDE.md 문구 그대로
  saveHelp: '저장하면 서로 공개된 상대의 답도 함께 보관돼요.', // CLAUDE.md 문구 그대로
  naverNote: '네이버 로그인은 검수 전이라 일부 계정만 이용할 수 있어요.',
  save: '내 계정에 저장하기',
  saved: '저장됨 ✓',
  unsave: '저장 취소',
  linkedAs: (provider, name) => `${PROVIDER_NAMES[provider] ?? ''} 계정에 연결됨${name ? ` · ${name}` : ''}`,
  noProviders: '지금은 로그인을 준비하고 있어요.',
  result: {
    linked: '계정에 연결했어요. 이제 다른 기기에서도 이 공간을 열 수 있어요.',
    none: '이 계정에 연결된 공간이 없어요. 먼저 쓰던 기기에서 로그인해 저장해 주세요.',
    already_linked: '이 기기는 이미 다른 계정에 연결돼 있어요.',
    partner_account: '상대가 이미 같은 계정으로 연결했어요. 각자 자기 계정으로 로그인해 주세요.',
    limit: '이 계정에는 이미 사이가 5개 있어요. 쓰지 않는 사이에서 나간 뒤 다시 연결해 주세요.',
    error: '로그인을 마치지 못했어요. 다시 시도해 주세요.',
  },
}

export const PROVIDER_NAMES = { kakao: '카카오', google: '구글', naver: '네이버' }
// 공식 버튼 레이블. 카카오는 카카오 디자인 가이드, 구글은 Google 브랜딩 가이드("Google로 로그인")
export const PROVIDER_LABELS = { kakao: '카카오 로그인', google: 'Google로 로그인', naver: '네이버 로그인' }

// ───────────── 로그인 유도 · 계정 칸 · 쓰던 공간으로 돌아가기 · 나가기 ─────────────

export const LOGIN_COPY = {
  headerButton: '로그인',
  sheetTitle: '로그인',
  sheetHelp: '지금 쓰는 공간과 기록을 내 계정에 연결해요. 연결하면 다른 기기에서도 이어서 볼 수 있어요.',
  sheetNote: '가입 없이 계속 써도 괜찮아요. 로그인은 언제든 할 수 있어요.',
  nudge: '로그인하면 다른 기기에서도 이어서 볼 수 있어요',
  nudgeButton: '카카오로 계속하기',
  nudgeClose: '닫기',
}

export const ACCOUNT_SECTION = {
  title: '내 계정',
  guest: '아직 로그인하지 않았어요. 이 기기에서만 공간을 열 수 있어요.',
  login: '로그인하기',
}

export const REJOIN_COPY = {
  title: (name) => `${name}님 다시 초대하기`,
  help: (name) => `${name}님이 휴대폰을 바꿨거나 접속을 잃었을 때 보내 주세요. 원래 닉네임과 기록 그대로 다시 들어와요.`,
  make: '다시 초대 코드 만들기',
  remake: '새로 만들기',
  remakeHelp: '코드는 한 번만 쓸 수 있어요. 새로 만들면 예전 코드는 바로 쓸 수 없어요.',
  shareText: (code) => `'사이'에서 쓰던 공간으로 돌아오는 코드예요: ${code}`,
}

export const KEY_COPY = {
  title: '내 열쇠 코드',
  help: '두 사람 모두 접속을 잃었을 때 쓰는 예비 코드예요. 나에게만 보여요. 상대에게 알려 주지 마세요.',
  show: '열쇠 코드 보기',
}

export const RETURN_COPY = {
  link: '다른 기기에서 쓰던 사이 불러오기',
  title: '쓰던 사이 불러오기',
  codeLabel: '다시 초대 코드 또는 열쇠 코드',
  codeHelp: "상대에게 '다시 초대하기'를 부탁해 받은 8자리 코드나, 내 열쇠 코드(12자리)를 넣어 주세요.",
  submit: '▶ 들어가기',
  loginTitle: '로그인해 둔 계정이 있으면',
  loginHelp: '이전에 계정에 연결해 둔 사이가 그대로 열려요.',
}

export const LEAVE_COPY = {
  title: '나가기',
  logout: '로그아웃',
  logoutHelp: '이 기기의 모든 사이에서 로그아웃해요. 다시 로그인하면 계정에 묶인 사이로 돌아올 수 있어요.',
  leave: '이 사이에서 나가기',
  leaveLinkedHelp: '이 기기에서 이 사이만 닫아요. 다시 로그인하면 돌아올 수 있어요.',
  // 로그아웃 전 경고: 계정에 묶이지 않은 사이가 이 기기에 있을 때
  unlinkedWarn: (n) => `이 기기에 계정에 묶이지 않은 사이가 ${n}개 있어요. 함께 로그아웃하면 이 기기에서는 다시 열 수 없어요.`,
  linkAndLogout: '계정에 묶고 로그아웃',
  keepAndLogout: '그 사이는 이 기기에 남기고 로그아웃',
  keptUnlinked: (n) => `계정에 묶지 못한 사이 ${n}개는 이 기기에 남겨 뒀어요.`,
  afterLeaveLinked: '이 사이에서 나왔어요. 다시 로그인하면 돌아올 수 있어요.',
  warn: '나가면 이 기기에서는 공간을 다시 열 수 없어요.',
  linkAndLeave: '카카오로 연결하고 나가기',
  recommended: '추천',
  justLeave: '그냥 나가기',
  cancel: '취소',
  // 나간 뒤 시작 화면
  afterLogout: '로그아웃했어요. 다시 로그인하면 이 공간으로 돌아올 수 있어요.',
  afterLinkLeave: '계정에 연결하고 이 기기에서 나왔어요. 다시 로그인하면 이 공간으로 돌아올 수 있어요.',
  afterLeave: "다시 들어오려면 상대에게 '다시 초대하기'를 부탁하세요.",
  keyLine: '내 열쇠 코드',
  cutOff: "이 기기에서는 더 이상 공간을 열 수 없어요. '쓰던 공간으로 돌아가기'로 다시 들어올 수 있어요.",
}

// ───────────── 여러 사이 · 우편함 (16단계) ─────────────

export const MAILBOX_COPY = {
  title: '우편함',
  newSpace: '+ 새 사이 만들기',
  headerButton: '우편함', // 사이 안 머리글 왼쪽 [‹ 우편함]
  newsDot: '다른 사이에 새 소식이 있어요', // 점의 스크린 리더용 설명(어느 사이·몇 개인지는 말하지 않는다)
  logo: '사이',
  join: '초대 코드로 들어가기',
  full: '사이는 한 사람당 5개까지예요. 쓰지 않는 사이에서 나가면 새로 만들거나 들어갈 수 있어요.',
  account: '계정',
  login: '로그인',
  waitingName: '새 사이', // 상대가 아직 안 들어온 사이의 기본 제목("새 사이 · 관계")
  me: (name) => `내 이름: ${name}`,
  // 내 차례(진한 테두리 + 연한 분홍 배경): 글자 뱃지
  badge: {
    new_card: '새 엽서',
    partner_answered: '답장 도착',
    answers_ready: '답장 도착',
  },
  // 그 밖(회색 테두리): 상태 문구
  status: {
    waiting_answer: (partner) => `${partner}님의 답을 기다리는 중`,
    waiting_partner: () => '초대를 기다리는 중',
    can_open: () => '다음 엽서를 열 수 있어요',
    quiet: () => '내일 새벽 4시에 새 엽서가 와요',
  },
  editAlias: '별칭 바꾸기',
  aliasSave: '저장',
  aliasCancel: '취소',
  aliasPlaceholder: (title) => `${title} (12자까지)`,
  loading: '사이를 불러오는 중이에요…',
  // 비회원이 두 번째 사이를 만들었을 때 한 번
  nudge: '사이가 늘었어요. 계정에 묶어 두면 잃어버리지 않아요.',
  nudgeLogin: '로그인하기',
  nudgeClose: '닫기',
}

// 사이 이름: 내가 붙인 별칭, 없으면 "상대 닉네임 · 관계"
export function spaceTitle(alias, partnerName, relationLabel) {
  return alias || `${partnerName ?? MAILBOX_COPY.waitingName} · ${relationLabel}`
}

// 옵션 · 이 사이에서의 나 (별칭은 나만, 닉네임은 상대에게 보인다)
export const SELF_COPY = {
  title: '이 사이',
  aliasLabel: '사이 별칭',
  aliasHelp: '나에게만 보이는 이름이에요. 상대에게는 보이지 않아요. 비우면 "상대 닉네임 · 관계"로 보여요.',
  nicknameLabel: '내 닉네임',
  nicknameHelp: '상대에게 보이는 내 이름이에요. 바꾸면 상대에게 알려 줘요.',
  save: '저장',
  saved: '저장했어요',
  saving: '저장하는 중…',
}

// 초대 링크로 들어가기 (이미 사이가 있는 기기 포함)
export const INVITE_JOIN_COPY = {
  title: (name) => `${name}님의 초대예요`,
  sub: (relation) => `${relation} 사이 · 새 사이로 들어갈까요?`,
  keep: '지금 쓰던 사이는 그대로 남아요.',
  full: '이미 두 사람이 함께하고 있는 사이예요.',
  checking: '초대를 확인하는 중이에요…',
}

// 로그인 직후 "이 기기의 다른 사이도 계정에 묶을까요?" (자동으로 묶지 않는다)
export const LINK_OTHERS_COPY = {
  title: '다른 사이도 묶을까요?',
  help: '이 기기의 다른 사이도 계정에 묶을까요? 이 기기를 다른 사람과 같이 쓴다면 내 사이만 골라 주세요. 묶은 사이는 다른 기기에서 로그인해도 불러와져요.',
  item: (partner, relation) => `${partner ?? '기다리는 중'} · ${relation}`,
  confirm: '고른 사이 묶기',
  confirmNone: '묶지 않고 계속', // 아무것도 고르지 않았을 때(오류 안내 대신 그대로 닫기)
  linking: '묶는 중…',
  skip: '지금은 넘기기',
  done: (n) => `사이 ${n}개를 계정에 묶었어요.`,
  failed: (n) => `사이 ${n}개는 묶지 못했어요(상대와 같은 계정이거나 계정의 사이가 5개예요).`,
}

// ───────────── 엽서 한 장의 흐름 (17단계 디자인 개편) ─────────────

export const POSTCARD_COPY = {
  title: '오늘의 엽서',
  pastTitle: '지난 엽서',
  arrived: '오늘의 엽서가 도착했어요',
  arrivedBonus: '한 장 더 도착했어요',
  heartSub: '다음 대화에 남긴 이야기예요',
  together: (name) => `${name}님과 함께 열어 보는 엽서예요`,
  alone: '상대가 들어오면 함께 열어 보는 엽서예요',
  open: '▶ 엽서 열기',
  windowHint: '엽서가 도착한 때부터 24시간 동안 답장할 수 있어요.',
  pausedHint: '상대가 들어오면 24시간이 시작돼요. 먼저 답장해 둘 수 있어요.',
  onlyMe: '지금은 나만 볼 수 있어요',
  writing: (name) => `${name}님이 답장을 쓰는 중이에요`,
  partnerMissed: (name) => `${name}님은 이번 엽서에 답장하지 않았어요`,
  sealedLabel: (name) => `${name}님의 답장이 봉인된 채 도착했어요`,
  waitBoth: '두 사람의 답장이 모이면 함께 열 수 있어요',
  partnerArrived: (name) => `${name}님의 답장이 도착했어요`,
  openBoth: '▶ 서로의 답장 열기',
  closedNoAnswer: '이번 엽서는 여기까지. 답장할 수 있는 24시간이 지났어요.',
  closedPartner: '이번 엽서는 여기까지. 내 답장은 나만 다시 볼 수 있어요.',
  loading: '엽서를 불러오는 중이에요…',
  loadFailed: '엽서를 불러오지 못했어요.',
}

// ───────────── 시작 화면 (봉투 연출) ─────────────

export const START_COPY = {
  line1: '질문 엽서 한 장으로',
  line2: '평소 꺼내기 어려운 이야기를 나눠요',
  sub: '연인, 부부, 부모님과 자녀 사이에서',
  create: '▶ 새 사이 만들기',
  join: '초대 코드로 들어가기',
  createTitle: '새 사이 만들기',
  createSubmit: '▶ 사이 만들기',
  joinTitle: '초대 코드로 들어가기',
  joinSubmit: '▶ 들어가기',
}

// 만들기·초대 코드·불러오기에서 빠진 값이 있을 때 [▶] 버튼을 누르면 그 칸 아래에(devlog 19)
export const FORM_ERRORS = {
  nickname: '닉네임을 적어 주세요',
  relation: '어떤 사이인지 골라 주세요',
  adultChild: '자녀가 만 19세 이상인지 확인해 주세요',
  inviteCode: '초대 코드 6자리를 적어 주세요',
  returnCode: '다시 초대 코드 8자리나 열쇠 코드 12자리를 적어 주세요',
  // devlog 20: 남은 주요 버튼도 같은 원칙
  answerChoice: '답을 골라 주세요',
  answerText: '답을 적어 주세요',
  heartText: '남길 이야기를 적어 주세요',
  noChange: '바뀐 내용이 없어요',
}
