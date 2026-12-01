// 답변 기록과 30일 자동 삭제 (CLAUDE.md '답변 기록')
import { DAY, dayStart } from './schedule.js'

export const KEEP_DAYS = 30

// 답(직접 쓴 글)이 지워지는 시각: 카드가 도착한 날(새벽 4시 기준)의 시작 + 30일
export function purgeAtFor(card) {
  return dayStart(card.arrived_at) + KEEP_DAYS * DAY
}

// 위 계산을 SQL로 (dayStart = floor((t + 5시간) / 하루) * 하루 - 5시간, 한국 시각 새벽 4시 기준)
const PURGE_AT_SQL = `(((c.arrived_at + 18000000) / 86400000) * 86400000 - 18000000 + ${KEEP_DAYS} * 86400000)`

// 매일 한 번(Cron) 실행한다.
// 1) 30일이 지난 카드의 답에서 직접 쓴 글(주관식·직접 쓸게요·덧붙이기)만 지운다.
//    고른 보기(choice_id)와 카드(질문·날짜·카테고리 = 질문 기록)는 남는다.
//    로그인해서 저장한 카드(saved_cards, 12단계)는 지우지 않는다.
// 2) 답하지 않고 닫힌 보너스 카드는 조용히 지운다(카드 규칙 11).
export async function purgeOldAnswers(db, now) {
  const [answers, bonus] = await db.batch([
    db
      .prepare(
        `UPDATE answers SET text = NULL, other_text = NULL, note = NULL, purged_at = ?
         WHERE purged_at IS NULL AND card_id IN (
           SELECT c.id FROM cards c
           WHERE ${PURGE_AT_SQL} <= ? AND c.id NOT IN (SELECT card_id FROM saved_cards)
         )`,
      )
      .bind(now, now),
    db.prepare('DELETE FROM cards WHERE is_bonus = 1 AND both_answered_at IS NULL AND closes_at <= ?').bind(now),
  ])
  return { purgedAnswers: answers.meta.changes, removedBonusCards: bonus.meta.changes }
}

// 우리가 나눈 이야기 N개: 둘 다 답한 카드(속마음·보너스 포함, 미응답 제외)
export async function storyCount(db, spaceId) {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM cards WHERE space_id = ? AND both_answered_at IS NOT NULL')
    .bind(spaceId)
    .first()
  return row.n
}
