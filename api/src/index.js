import { Hono } from 'hono'
import { cors } from 'hono/cors'

const app = new Hono()

// 앱(Capacitor)으로 감쌀 수 있게 CORS를 허용한다. 로그인은 쿠키가 아닌 Authorization 헤더 토큰.
app.use('*', async (c, next) => {
  const origins = (c.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return cors({
    origin: (origin) => (origins.includes(origin) ? origin : null),
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })(c, next)
})

app.get('/api/health', async (c) => {
  // D1 연결 확인용. 6단계에서 실제 테이블을 만든다.
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first()
  return c.json({ ok: true, db: row?.ok === 1, time: new Date().toISOString() })
})

export default app
