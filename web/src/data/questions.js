// 원본은 저장소 루트의 data/questions.json 하나만 둔다(사본을 만들지 않음).
// 6단계에서 서버(D1 시드)로 옮기면 이 파일은 API 호출로 바뀐다.
import data from '../../../data/questions.json'

export const questions = data.questions
export const categories = data.meta.categories
export const levels = data.meta.levels

export const RELATIONS = {
  couple: '커플',
  married: '부부',
  parent_child: '부모와 자녀',
}

export function findQuestion(id) {
  return questions.find((q) => q.id === id) ?? null
}

// 임시 뽑기: 관계·단계가 맞고 태그가 없는 질문(공간 옵션 기본값) 중 무작위.
// 태그 규칙과 단계 섞기(levelMix)는 8단계에서 서버로 옮긴다.
export function pickQuestion({ relation, level, type = 'all', excludeId }) {
  const pool = questions.filter(
    (q) =>
      q.relations.includes(relation) &&
      q.level === level &&
      q.tags.length === 0 &&
      (type === 'all' || q.type === type) &&
      q.id !== excludeId,
  )
  if (pool.length === 0) return null
  return pool[Math.floor(Math.random() * pool.length)]
}
