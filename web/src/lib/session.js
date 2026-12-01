// 이 기기의 사이들(여러 사이, 16단계). 사이마다 서버가 발급한 참여 토큰이 따로 있고, 기기(localStorage)에만 둔다.
// { items: [{ token, spaceId }], current: token }
// - current: 지금 보는 사이. 로그인하러 다녀오거나 새로고침했을 때 그 사이로 돌아가는 데 쓴다.
// - spaceId: 서버 응답에서 알게 되면 채운다(예전 저장 방식에서 옮겨 온 토큰은 처음엔 null).
// 예전 방식(uri-token-v1: 토큰 하나)은 처음 읽을 때 그대로 옮긴다. 기존 사용자는 할 일이 없다.
const KEY = 'uri-spaces-v1'
const OLD_KEY = 'uri-token-v1'
const OLD_DRAFT_KEY = 'uri-heart-draft-v1' // 예전 속마음 쓰던 글(기기에 하나) → 옮겨 온 사이의 것으로

let memory = null // 저장할 수 없는 환경(사생활 보호 모드 등)이면 이번 방문 동안만 유지

// 매번 저장소에서 읽는다(다른 탭에서 바꾼 것도 반영되게)
function read() {
  let state = null
  try {
    state = JSON.parse(localStorage.getItem(KEY))
    if (!state) {
      const old = localStorage.getItem(OLD_KEY)
      state = old ? { items: [{ token: old, spaceId: null, legacy: true }], current: old } : { items: [], current: null }
      localStorage.setItem(KEY, JSON.stringify(state))
      localStorage.removeItem(OLD_KEY)
    }
  } catch {
    return memory ?? { items: [], current: null }
  }
  if (!state || !Array.isArray(state.items)) return { items: [], current: null }
  return state
}

function write(state) {
  memory = state
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // 무시
  }
}

export function getItems() {
  return read().items
}

export function getTokens() {
  return read().items.map((x) => x.token)
}

// 지금 보는 사이의 토큰(기기에 있는 것만)
export function getCurrent() {
  const { items, current } = read()
  return items.some((x) => x.token === current) ? current : null
}

export function setCurrent(token) {
  write({ ...read(), current: token })
}

// 새 사이(또는 다시 받은 토큰)를 더한다. 같은 사이를 이미 갖고 있으면 토큰만 바꾼다.
export function addSpace(token, spaceId, { makeCurrent = true } = {}) {
  const { items, current } = read()
  const rest = items.filter((x) => x.token !== token && !(spaceId && x.spaceId === spaceId))
  write({ items: [...rest, { token, spaceId: spaceId ?? null }], current: makeCurrent ? token : current })
}

// 서버 응답으로 알게 된 사이 id를 채운다. 예전 방식에서 옮겨 온 토큰이면 예전 속마음 쓰던 글도 그 사이로 옮긴다.
export function setSpaceId(token, spaceId) {
  const state = read()
  const item = state.items.find((x) => x.token === token)
  if (!item || item.spaceId === spaceId) return
  if (item.legacy) {
    try {
      const draft = localStorage.getItem(OLD_DRAFT_KEY)
      if (draft) localStorage.setItem(heartDraftKey(spaceId), draft)
      localStorage.removeItem(OLD_DRAFT_KEY)
    } catch {
      // 무시
    }
  }
  write({
    ...state,
    items: state.items.map((x) => (x.token === token ? { token, spaceId } : x)),
  })
}

export function removeToken(token) {
  const { items, current } = read()
  write({ items: items.filter((x) => x.token !== token), current: current === token ? null : current })
}

// 속마음 쓰던 글은 사이마다 따로 둔다
export function heartDraftKey(spaceId) {
  return `uri-heart-draft-v1:${spaceId}`
}
