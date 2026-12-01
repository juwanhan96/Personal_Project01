// 질문 원본은 저장소 루트의 data/questions.json 하나. Worker를 빌드할 때 함께 묶인다.
import data from '../../../data/questions.json'

const byId = new Map(data.questions.map((q) => [q.id, q]))

// 현재 단계별로 카드 단계를 뽑는 비율 (meta.levelMix, 예: 2단계 = 1단계 30% · 2단계 70%)
export const LEVEL_MIX = data.meta.levelMix

export function getQuestion(id) {
  return byId.get(id) ?? null
}

// 태그 규칙 (data/questions.json meta.tagRules). 태그가 여러 개면 모두 만족해야 후보.
// 모르는 태그는 후보에서 뺀다(안전한 쪽).
function tagAllowed(tag, space) {
  switch (tag) {
    case 'faith':
      return space.faith === 'both'
    case 'faith_one_side':
      return space.faith === 'one_side'
    case 'wedding':
      return space.relation === 'couple' && space.wedding === 1
    case 'kids':
      return space.relation === 'married' && space.kids === 1
    case 'diff_church':
      return space.faith === 'both' && space.diff_church === 1
    default:
      return false
  }
}

export function isEligible(question, space) {
  return question.relations.includes(space.relation) && question.tags.every((t) => tagAllowed(t, space))
}

// 지금 단계에서 공간 옵션에 맞는 질문을 하나 뽑는다.
// 아직 안 쓴 질문을 먼저 쓰고, 다 썼으면 오래전에 쓴 질문을 다시 쓴다(잠정. CLAUDE.md '아직 정할 것').
// 단계 섞기(levelMix)와 깊이 조절은 8단계에서 붙인다.
export function pickQuestion(space, { level, usedIds = [], type = 'all' }) {
  const pool = data.questions.filter(
    (q) => q.level === level && isEligible(q, space) && (type === 'all' || q.type === type),
  )
  if (pool.length === 0) return null
  const used = new Set(usedIds)
  const fresh = pool.filter((q) => !used.has(q.id))
  if (fresh.length > 0) return fresh[Math.floor(Math.random() * fresh.length)]
  // usedIds는 최근 것부터 들어 있으므로, 가장 마지막에 나오는(가장 오래된) 질문을 고른다
  const order = new Map(usedIds.map((id, i) => [id, i]))
  return pool.reduce((a, b) => ((order.get(b.id) ?? -1) > (order.get(a.id) ?? -1) ? b : a))
}

// 화면에 보낼 질문 모양 (파노라마 소품 키 prop 등 내부 값은 빼고 보낸다)
export function publicQuestion(q) {
  return {
    id: q.id,
    text: q.text,
    type: q.type,
    category: q.category,
    level: q.level,
    choices: q.type === 'choice' ? q.choices.map(({ id, label }) => ({ id, label })) : undefined,
    allowOther: q.type === 'choice' ? q.allowOther !== false : undefined,
    allowNote: q.type === 'choice' ? q.allowNote !== false : undefined,
  }
}
