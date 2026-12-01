// 잘못된 코드를 계속 넣는 시도 막기: 접속한 곳(IP)마다 WINDOW 안에 MAX_FAILS번까지만 틀릴 수 있다.
// 맞는 코드를 넣어도 이미 막힌 동안은 받지 않는다(맞을 때까지 계속 넣어 보는 것을 막기 위해).
export const MAX_FAILS = 5
export const WINDOW = 10 * 60 * 1000

function bucketOf(c) {
  // 개발 도구가 켜진 로컬에서만 테스트가 접속한 곳을 나눠 쓸 수 있게 한다
  const debug = c.env.DEV_TOOLS === '1' ? c.req.header('X-Debug-IP') : null
  return `return:${debug ?? c.req.header('CF-Connecting-IP') ?? 'local'}`
}

// 막혀 있으면 다시 시도할 수 있는 시각, 아니면 null
export async function blockedUntil(c, now) {
  const row = await c.env.DB.prepare('SELECT fails, window_start FROM code_attempts WHERE bucket = ?').bind(bucketOf(c)).first()
  if (!row || now - row.window_start >= WINDOW) return null
  return row.fails >= MAX_FAILS ? row.window_start + WINDOW : null
}

export async function recordFail(c, now) {
  const bucket = bucketOf(c)
  // 창이 지났으면 새로 세고, 아니면 1 늘린다
  await c.env.DB.prepare(
    `INSERT INTO code_attempts (bucket, fails, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT(bucket) DO UPDATE SET
       fails = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE fails + 1 END,
       window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END`,
  )
    .bind(bucket, now, WINDOW)
    .run()
}
