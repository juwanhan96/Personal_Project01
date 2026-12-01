// 우편함(여러 사이, 16단계): 이 기기의 사이 목록. 토큰은 주소창이 아니라 요청 본문으로 보낸다.
import { apiFetch } from './api'
import { getItems, removeToken, setSpaceId } from './session'

// 정렬: 내 차례(새 카드·답장 도착) → 다음 카드를 열 수 있음 → 그 밖(상대 차례·오늘은 여기까지·초대 기다림), 같은 단계 안에서는 최근 활동 순
const rank = (x) => (x.hasNews ? 0 : x.status === 'can_open' ? 1 : 2)
export function sortMailbox(items) {
  return [...items].sort((a, b) => rank(a) - rank(b) || b.lastActivityAt - a.lastActivityAt)
}

// 서버에 없는 토큰(다른 기기에서 다시 초대 코드로 들어와 끊긴 경우 등)은 기기에서도 지운다
export async function loadMailbox() {
  const stored = getItems()
  if (stored.length === 0) return []
  const { items } = await apiFetch('/api/spaces/list', { method: 'POST', body: { tokens: stored.map((x) => x.token) } })
  const out = []
  for (const it of items) {
    const token = stored[it.i]?.token
    if (!token) continue
    if (it.gone) {
      removeToken(token)
      continue
    }
    setSpaceId(token, it.spaceId)
    out.push({ ...it, token })
  }
  return out
}
