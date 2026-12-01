// 화면에 쓰는 이름표. 질문 본문은 서버가 보내 주므로 화면은 질문 파일을 들고 있지 않는다.
// 값은 data/questions.json의 meta와 같게 유지한다.
export const CATEGORY_LABELS = {
  daily: '일상·취향',
  faith: '신앙·교회생활',
  future: '관계·감정·미래',
  heart: '내가 쓴 엽서',
}

export const LEVEL_LABELS = {
  1: '가벼운 일상',
  2: '서로를 알아가는',
  3: '깊은 이야기',
}

export const RELATIONS = {
  couple: '커플',
  married: '부부',
  parent_child: '부모와 자녀',
}
