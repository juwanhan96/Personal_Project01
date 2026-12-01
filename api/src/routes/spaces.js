import { Hono } from 'hono'
import { fail, readJson } from '../lib/http.js'
import { hashToken, newInviteCode, newToken, requireMember } from '../lib/auth.js'
import { getNow } from '../lib/time.js'
import { startPausedCards, withDailyLimit } from '../lib/cards.js'
import { START_LEVEL, dayKey, nextReset } from '../lib/schedule.js'
import { storyCount } from '../lib/records.js'

const RELATIONS = ['couple', 'married', 'parent_child']
const FAITH = ['both', 'one_side', 'none']
const NICKNAME_MAX = 12
const NOTICE_WINDOW = 3 * 24 * 60 * 60 * 1000 // 상대의 변경 알림은 3일 동안 보여 준다

const spaces = new Hono()

function cleanNickname(v) {
  return typeof v === 'string' ? v.trim().slice(0, NICKNAME_MAX) : ''
}

// viewerId 입장에서 본 공간. 결혼 준비 중 요청은 '내가 보냄 / 상대가 보냄'으로 바꿔 보낸다.
export function spaceView(space, viewerId) {
  const requested = space.wedding_requested_by
  return {
    id: space.id,
    relation: space.relation,
    inviteCode: space.invite_code,
    options: {
      faith: space.faith,
      diffChurch: space.diff_church === 1,
      kids: space.kids === 1,
      wedding: space.wedding === 1,
      weddingRequest: requested ? (requested === viewerId ? 'me' : 'partner') : null,
    },
    dailyLimit: space.daily_limit,
    dailyLimitNext: space.daily_limit_next ?? null, // 내일부터 적용될 값
    currentLevel: space.current_level,
  }
}

// 공간을 만들 때 고른 옵션. 관계에 맞지 않는 옵션은 무시한다.
function parseCreateOptions(relation, raw = {}) {
  const faith = FAITH.includes(raw.faith) ? raw.faith : 'none' // 기본값: 신앙 질문 빼기
  return {
    faith,
    diffChurch: faith === 'both' && raw.diffChurch === true ? 1 : 0,
    kids: relation === 'married' && raw.kids === true ? 1 : 0,
    // 결혼 준비 중은 혼자 켤 수 없다: 만든 사람의 "함께 켤까요?" 요청으로만 남긴다
    weddingRequest: relation === 'couple' && raw.wedding === true,
  }
}

async function addEvent(db, spaceId, actorId, type, payload, now) {
  await eventStatement(db, spaceId, actorId, type, payload, now).run()
}

async function addMember(db, spaceId, nickname, now) {
  const token = newToken()
  const member = { id: crypto.randomUUID(), space_id: spaceId, nickname }
  await db
    .prepare('INSERT INTO members (id, space_id, nickname, token_hash, joined_at) VALUES (?, ?, ?, ?, ?)')
    .bind(member.id, spaceId, nickname, await hashToken(token), now)
    .run()
  return { token, member }
}

// 공간 만들기: 닉네임 + 관계 유형 + 옵션. 응답의 token을 기기에 저장해 이후 요청 헤더에 넣는다.
export async function createSpace(c, { nickname, relation, options }) {
  const db = c.env.DB
  const now = getNow(c)
  const opt = parseCreateOptions(relation, options)
  // 초대 코드가 겹치면 다시 뽑는다
  for (let i = 0; i < 5; i++) {
    const spaceId = crypto.randomUUID()
    try {
      await db
        .prepare(
          `INSERT INTO spaces (id, relation, invite_code, faith, diff_church, kids, current_level, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        // 관계의 시작 단계에서 출발한다(부부는 2단계)
        .bind(spaceId, relation, newInviteCode(), opt.faith, opt.diffChurch, opt.kids, START_LEVEL[relation], now)
        .run()
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) continue
      throw e
    }
    const { token, member } = await addMember(db, spaceId, nickname, now)
    if (opt.weddingRequest) {
      await db.prepare('UPDATE spaces SET wedding_requested_by = ? WHERE id = ?').bind(member.id, spaceId).run()
    }
    const row = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(spaceId).first()
    return { token, member: { id: member.id, nickname }, space: spaceView(row, member.id) }
  }
  throw new Error('초대 코드를 만들지 못했어요')
}

export async function joinSpace(c, { inviteCode, nickname }) {
  const db = c.env.DB
  const now = getNow(c)
  const space = await db.prepare('SELECT * FROM spaces WHERE invite_code = ?').bind(inviteCode).first()
  if (!space) return { error: [404, 'INVITE_NOT_FOUND', '초대 코드를 다시 확인해 주세요.'] }
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE space_id = ?').bind(space.id).first()
  if (n >= 2) return { error: [409, 'SPACE_FULL', '이미 두 사람이 함께하고 있는 공간이에요.'] }
  const { token, member } = await addMember(db, space.id, nickname, now)
  await addEvent(db, space.id, member.id, 'partner_joined', null, now)
  // 상대가 들어온 순간을 첫 카드의 도착 시각으로: 멈춰 있던 24시간이 지금부터 시작된다
  await startPausedCards(db, space.id, now)
  return { token, member: { id: member.id, nickname }, space: spaceView(space, member.id) }
}

spaces.post('/', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  if (!RELATIONS.includes(body.relation)) return fail(c, 400, 'INVALID_RELATION', '관계를 골라 주세요.')
  // 부모와 자녀 질문은 성인 자녀 기준이라, 만드는 사람에게 '자녀가 만 19세 이상' 확인을 받는다
  if (body.relation === 'parent_child' && body.options?.adultChild !== true) {
    return fail(c, 400, 'ADULT_CHILD_REQUIRED', '자녀가 만 19세 이상인지 확인해 주세요.')
  }
  return c.json(await createSpace(c, { nickname, relation: body.relation, options: body.options }), 201)
})

spaces.post('/join', async (c) => {
  const body = await readJson(c)
  const nickname = cleanNickname(body.nickname)
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : ''
  if (!nickname) return fail(c, 400, 'INVALID_NICKNAME', '닉네임을 적어 주세요.')
  if (!/^[A-Z0-9]{6}$/.test(inviteCode)) return fail(c, 400, 'INVALID_INVITE', '초대 코드는 6자리예요.')
  const result = await joinSpace(c, { inviteCode, nickname })
  if (result.error) return fail(c, ...result.error)
  return c.json(result, 201)
})

async function meView(c, member) {
  const db = c.env.DB
  const now = getNow(c)
  const [rawSpace, partner, events] = await Promise.all([
    db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first(),
    db.prepare('SELECT nickname FROM members WHERE space_id = ? AND id <> ?').bind(member.space_id, member.id).first(),
    // 상대가 한 일만 알림으로 보낸다(내가 한 일은 이미 안다)
    db
      .prepare(
        `SELECT id, type, payload, created_at FROM space_events
         WHERE space_id = ? AND actor_id IS NOT NULL AND actor_id <> ? AND created_at > ?
         ORDER BY created_at DESC LIMIT 10`,
      )
      .bind(member.space_id, member.id, now - NOTICE_WINDOW)
      .all(),
  ])
  const space = withDailyLimit(rawSpace, now)
  return {
    member: { id: member.id, nickname: member.nickname },
    partner: partner ? { nickname: partner.nickname } : null,
    space: spaceView(space, member.id),
    storyCount: await storyCount(db, member.space_id), // 우리가 나눈 이야기 N개
    notices: events.results.map((e) => ({
      id: e.id,
      type: e.type,
      payload: e.payload ? JSON.parse(e.payload) : null,
      createdAt: e.created_at,
    })),
  }
}

spaces.get('/me', requireMember, async (c) => c.json(await meView(c, c.get('member'))))

// 질문 방향 옵션 바꾸기. 두 사람 누구나 바꿀 수 있고, 바뀐 내용은 상대에게 알림으로 보인다.
// 다음 카드부터 적용된다(카드를 뽑을 때 그 시점의 옵션을 쓰므로 따로 할 일이 없다).
// 예외 · 결혼 준비 중: 켜기는 두 사람 모두 동의해야 하고, 끄기는 한 사람만 해도 바로 꺼진다.
spaces.patch('/options', requireMember, async (c) => {
  const db = c.env.DB
  const member = c.get('member')
  const now = getNow(c)
  const body = await readJson(c)
  const space = await db.prepare('SELECT * FROM spaces WHERE id = ?').bind(member.space_id).first()

  const updates = [] // [칸, 값, 알림에 쓸 이름]
  if ('faith' in body) {
    if (!FAITH.includes(body.faith)) return fail(c, 400, 'INVALID_OPTION', '신앙 질문 옵션을 다시 골라 주세요.')
    if (body.faith !== space.faith) updates.push(['faith', body.faith, 'faith'])
  }
  if ('diffChurch' in body) {
    if (typeof body.diffChurch !== 'boolean') return fail(c, 400, 'INVALID_OPTION', '같은 교회 옵션을 다시 골라 주세요.')
    if (Number(body.diffChurch) !== space.diff_church) updates.push(['diff_church', Number(body.diffChurch), 'diffChurch'])
  }
  if ('kids' in body) {
    if (space.relation !== 'married' || typeof body.kids !== 'boolean') {
      return fail(c, 400, 'INVALID_OPTION', '자녀 옵션은 부부 공간에서만 쓸 수 있어요.')
    }
    if (Number(body.kids) !== space.kids) updates.push(['kids', Number(body.kids), 'kids'])
  }
  // 하루 카드 수: 다음 날(새벽 4시)부터 적용. 지금 값과 같게 고르면 예약을 취소한다
  let dailyLimitStatement = null
  if ('dailyLimit' in body) {
    const n = body.dailyLimit
    if (!Number.isInteger(n) || n < 1 || n > 5) return fail(c, 400, 'INVALID_OPTION', '하루 카드는 1~5장 사이로 골라 주세요.')
    // 지금 시각에 적용 중인 값(예약이 이미 시작됐으면 그 값)을 확정해 두고 새 예약을 건다
    const current = withDailyLimit(space, now)
    if (n === current.daily_limit) {
      if (current.daily_limit_next || current.daily_limit !== space.daily_limit) {
        dailyLimitStatement = db
          .prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = NULL, daily_limit_next_from = NULL WHERE id = ?')
          .bind(current.daily_limit, space.id)
      }
    } else if (n !== current.daily_limit_next) {
      dailyLimitStatement = db
        .prepare('UPDATE spaces SET daily_limit = ?, daily_limit_next = ?, daily_limit_next_from = ? WHERE id = ?')
        .bind(current.daily_limit, n, dayKey(nextReset(now)), space.id)
    }
  }

  if ('wedding' in body && (space.relation !== 'couple' || typeof body.wedding !== 'boolean')) {
    return fail(c, 400, 'INVALID_OPTION', '결혼 준비 중 옵션은 커플 공간에서만 쓸 수 있어요.')
  }

  const statements = []
  if (dailyLimitStatement) {
    statements.push(dailyLimitStatement, eventStatement(db, space.id, member.id, 'option_changed', { option: 'dailyLimit', value: body.dailyLimit }, now))
  }
  for (const [column, value, name] of updates) {
    statements.push(db.prepare(`UPDATE spaces SET ${column} = ? WHERE id = ?`).bind(value, space.id))
    statements.push(eventStatement(db, space.id, member.id, 'option_changed', { option: name, value }, now))
  }

  if (body.wedding === true && space.wedding === 0) {
    if (space.wedding_requested_by && space.wedding_requested_by !== member.id) {
      // 상대가 먼저 요청했고 내가 동의 → 켜짐
      statements.push(
        db
          .prepare('UPDATE spaces SET wedding = 1, wedding_on_at = ?, wedding_requested_by = NULL WHERE id = ?')
          .bind(now, space.id),
        eventStatement(db, space.id, member.id, 'wedding_on', null, now),
      )
    } else if (!space.wedding_requested_by) {
      // 내가 먼저 요청 → 상대에게 "함께 켤까요?"
      statements.push(
        db.prepare('UPDATE spaces SET wedding_requested_by = ? WHERE id = ?').bind(member.id, space.id),
        eventStatement(db, space.id, member.id, 'wedding_requested', null, now),
      )
    }
  } else if (body.wedding === false) {
    if (space.wedding === 1) {
      // 끄기는 한 사람만 해도 바로
      statements.push(
        db.prepare('UPDATE spaces SET wedding = 0, wedding_on_at = NULL WHERE id = ?').bind(space.id),
        eventStatement(db, space.id, member.id, 'wedding_off', null, now),
      )
    } else if (space.wedding_requested_by) {
      // 보낸 요청 거두기, 또는 받은 요청을 지금은 넘기기.
      // 넘긴 사실은 상대에게 알리지 않는다(거절처럼 느껴지는 부담을 만들지 않기 위해). 요청만 조용히 사라진다.
      statements.push(db.prepare('UPDATE spaces SET wedding_requested_by = NULL WHERE id = ?').bind(space.id))
    }
  }

  if (statements.length > 0) await db.batch(statements)
  return c.json(await meView(c, member))
})

function eventStatement(db, spaceId, actorId, type, payload, now) {
  return db
    .prepare('INSERT INTO space_events (id, space_id, actor_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), spaceId, actorId, type, payload ? JSON.stringify(payload) : null, now)
}

export default spaces
