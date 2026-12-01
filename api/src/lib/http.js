// 오류 응답 모양을 하나로 맞춘다: { error: 'CODE', message: '사람이 읽는 문장' }
export function fail(c, status, error, message) {
  return c.json({ error, message }, status)
}

export async function readJson(c) {
  try {
    const body = await c.req.json()
    return body && typeof body === 'object' ? body : {}
  } catch {
    return {}
  }
}
