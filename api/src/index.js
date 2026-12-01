import { Hono } from 'hono'
import { cors } from 'hono/cors'
import spaces from './routes/spaces.js'
import cards from './routes/cards.js'
import hearts from './routes/hearts.js'
import records from './routes/records.js'
import account from './routes/account.js'
import { makeAuth } from './lib/better-auth.js'
import { purgeOldAnswers } from './lib/records.js'
import dev from './routes/dev.js'

const app = new Hono()

// 앱(Capacitor)으로 감쌀 수 있게 CORS를 허용한다. 로그인은 쿠키가 아닌 Authorization 헤더 토큰.
app.use('*', async (c, next) => {
  const origins = (c.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return cors({
    origin: (origin) => (origins.includes(origin) ? origin : null),
    allowHeaders: ['Content-Type', 'Authorization', 'X-Debug-Now'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })(c, next)
})

app.get('/api/health', async (c) => {
  const row = await c.env.DB.prepare('SELECT 1 AS ok').first()
  return c.json({ ok: true, db: row?.ok === 1, time: new Date().toISOString() })
})

app.route('/api/spaces', spaces)
app.route('/api/cards', cards)
app.route('/api/heart-notes', hearts)
app.route('/api/records', records)
app.route('/api/account', account)
// Better Auth (카카오·구글·네이버 로그인 시작·콜백). 콜백 주소: {API}/api/auth/callback/{제공자}
app.on(['GET', 'POST'], '/api/auth/*', (c) => makeAuth(c.env).handler(c.req.raw))
app.route('/api/dev', dev)

app.notFound((c) => c.json({ error: 'NOT_FOUND', message: '없는 주소예요.' }, 404))
app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'SERVER_ERROR', message: '잠시 후 다시 시도해 주세요.' }, 500)
})

// 매일 한 번(Cron Trigger, wrangler.jsonc triggers.crons): 30일 지난 답의 글 지우기 + 답하지 않은 보너스 카드 정리
export default {
  fetch: app.fetch,
  async scheduled(event, env, ctx) {
    ctx.waitUntil(purgeOldAnswers(env.DB, Date.now()).then((r) => console.log('정리', JSON.stringify(r))))
  },
}
