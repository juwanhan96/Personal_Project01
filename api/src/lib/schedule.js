// 카드의 하루와 단계 규칙 (CLAUDE.md "카드 규칙" 1·4·5)
import { HOUR } from './time.js'
import { LEVEL_MIX } from './questions.js'

export const DAY = 24 * HOUR
const KST = 9 * HOUR // 한국 시각
const RESET = 4 * HOUR // 하루는 새벽 4시에 바뀐다(잠정)
const WEDDING_FREE_DAYS = 3 // 커플 '결혼 준비 중': 공간 생성 후 처음 3일은 하루 한 단계 제한 없음

// now가 속한 하루의 시작(한국 시각 새벽 4시)을 Unix 밀리초로
export function dayStart(now) {
  const shifted = now + KST - RESET
  return Math.floor(shifted / DAY) * DAY - KST + RESET
}

// 하루를 가리키는 이름 'YYYY-MM-DD' (새벽 4시 기준. 12월 2일 새벽 3시는 아직 '12월 1일')
export function dayKey(now) {
  return new Date(now + KST - RESET).toISOString().slice(0, 10)
}

export function nextReset(now) {
  return dayStart(now) + DAY
}

// 보너스 카드: 오늘 카드를 다 쓴 뒤 하루 최대 이만큼 더 받을 수 있다(카드 규칙 11)
export const BONUS_PER_DAY = 2

// 관계별 시작 단계 (CLAUDE.md '관계 유형' 표: 커플 1, 부부 2, 부모와 성인 자녀 1)
export const START_LEVEL = { couple: 1, married: 2, parent_child: 1 }

const DEPTH = { lighter: -1, same: 0, deeper: 1 }

// 다음 서비스 카드의 단계를 정한다.
// - prev: 직전 서비스 카드(속마음 카드는 단계로 보지 않으므로 제외), prevStatus: 그 카드의 상태
// - votes: prev에 대한 두 사람의 깊이 선택. 없으면 '지금 정도로'
// 반환: { level: 새 현재 단계, cardLevel: 이번 카드의 단계, mixed: 하위 단계 섞기로 나온 카드인지, raised }
export function planLevel({ space, prev, prevStatus, votes, now, random = Math.random }) {
  let level = space.current_level
  let raised = false

  if (prev && prevStatus === 'closed') {
    // 한 사람이라도 답하지 않고 닫힌 카드 → 한 단계 가볍게 (1단계면 다른 1단계 질문)
    level = Math.max(1, level - 1)
  } else if (prev && prevStatus === 'answered') {
    // 두 사람의 선택 중 낮은 쪽. 고르지 않은 사람은 '지금 정도로'
    const picks = [votes[0]?.choice, votes[1]?.choice].map((c) => DEPTH[c ?? 'same'] ?? 0)
    const delta = Math.min(...picks)
    if (delta < 0) level = Math.max(1, level - 1)
    if (delta > 0 && level < 3) {
      const weddingFree =
        space.relation === 'couple' && space.wedding === 1 && now < space.created_at + WEDDING_FREE_DAYS * DAY
      // 하루 최대 한 단계만 올라간다
      if (weddingFree || space.level_raised_on !== dayKey(now)) {
        level += 1
        raised = true
      }
    }
  }
  // prev가 아직 진행 중(open)이면 단계를 그대로 둔다

  // 하위 단계 섞기(윤활제). 1단계는 섞지 않고, 하위 카드가 연속 두 번 나오지 않게 한다.
  // 공간의 첫 카드(직전 서비스 카드 없음)는 섞지 않고 관계의 시작 단계 질문으로 준다(카드 규칙 10).
  let cardLevel = level
  if (level > 1 && prev && prev.is_mixed !== 1) {
    const mix = LEVEL_MIX[level] ?? { [level]: 1 }
    const r = random()
    let acc = 0
    for (const l of [1, 2, 3]) {
      acc += mix[l] ?? 0
      if (r < acc) {
        cardLevel = l
        break
      }
    }
  }
  return { level, cardLevel, mixed: cardLevel < level, raised }
}
