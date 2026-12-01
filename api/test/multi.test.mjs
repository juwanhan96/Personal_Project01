// 16단계 여러 사이와 우편함: 다른 사이 노출 없음 · 최대 5개 · 우편함 목록 · 계정에 묶기 · 다른 기기에서 전부 불러오기
// 로컬 API(8787, DEV_TOOLS=1)가 켜져 있어야 한다. 계정 관련 테스트는 로그인 제공자(카카오)가 켜져 있을 때만 실행한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE = process.env.API_BASE ?? 'http://localhost:8787'

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-Debug-IP': `m-${Math.random()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, data: await res.json().catch(() => null) }
}

const uid = () => String(Math.floor(Math.random() * 1e12))
const create = (nickname, relation, deviceTokens = []) =>
  call('POST', '/api/spaces', {
    body: { nickname, relation, deviceTokens, options: relation === 'parent_child' ? { adultChild: true } : {} },
  })
const join = (nickname, inviteCode, deviceTokens = []) => call('POST', '/api/spaces/join', { body: { nickname, inviteCode, deviceTokens } })
const list = (tokens) => call('POST', '/api/spaces/list', { body: { tokens } })
const ticket = async (token) => {
  const r = await call('POST', '/api/account/ticket', { token, body: { provider: 'kakao' } })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  return new URL(r.data.url).searchParams.get('h')
}
const fakeLogin = async (body) => (await call('POST', '/api/dev/fake-login', { body })).data.location
const linkAccount = async (token, accountId, name = '테스트') => fakeLogin({ h: await ticket(token), provider: 'kakao', accountId, name })

async function answer(token, cardId, question, secret) {
  const body = question.type === 'choice' ? { choiceId: '__other', otherText: secret } : { text: secret }
  const r = await call('POST', `/api/cards/${cardId}/answers`, { token, body })
  assert.equal(r.status, 201, JSON.stringify(r.data))
}

// 두 사람이 지금 카드에 답하고(답에 비밀 문구), 첫 사람이 열어본다
async function talk(t1, t2, s1, s2) {
  const { card } = (await call('GET', '/api/cards/current', { token: t1 })).data
  await answer(t1, card.id, card.question, s1)
  await answer(t2, card.id, card.question, s2)
  assert.equal((await call('POST', `/api/cards/${card.id}/open`, { token: t1 })).status, 200)
}

const loginOn = await call('GET', '/api/account/providers').then((r) => r.data?.providers?.includes('kakao'))
const needLogin = { skip: loginOn ? false : '카카오 로그인이 꺼져 있어 건너뜀' }

// 한 사람이 볼 수 있는 응답 전부(내 정보·지금 카드·기록·계정·우편함)
async function everything(token) {
  const out = {}
  out.me = (await call('GET', '/api/spaces/me', { token })).data
  out.card = (await call('GET', '/api/cards/current', { token })).data
  out.records = (await call('GET', '/api/records', { token })).data
  out.account = (await call('GET', '/api/account/me', { token })).data
  out.list = (await list([token])).data
  return out
}

function assertHidden(label, data, forbidden) {
  const json = JSON.stringify(data)
  for (const [what, value] of Object.entries(forbidden)) {
    assert.ok(value && !json.includes(value), `${label}: 다른 사이의 ${what}(${value})가 응답에 있음`)
  }
}

test('상대는 내 다른 사이를 알 수 없다: A가 B와 커플, A가 C와 부모와 자녀', async () => {
  // A의 기기: 사이 1(커플, 하린) + 사이 2(부모와 자녀, 막내)
  const a1 = (await create('하린', 'couple')).data
  const b = (await join('민준', a1.space.inviteCode)).data
  const a2r = await create('막내', 'parent_child', [a1.token])
  assert.equal(a2r.status, 201, JSON.stringify(a2r.data))
  const a2 = a2r.data
  const cc = (await join('엄마', a2.space.inviteCode)).data

  // 두 사이 모두 대화하고(비밀 문구), 알림이 생길 일을 만든다
  const tag = uid()
  await talk(a1.token, b.token, `SEC-A1-${tag}`, `SEC-B-${tag}`)
  await talk(a2.token, cc.token, `SEC-A2-${tag}`, `SEC-C-${tag}`)
  await call('PATCH', '/api/spaces/options', { token: a2.token, body: { faith: 'both' } }) // 사이 2에만 알림
  await call('PATCH', '/api/spaces/options', { token: a1.token, body: { dailyLimit: 4 } }) // 사이 1에만 알림
  const rejoin2 = (await call('POST', '/api/spaces/rejoin-code', { token: a2.token })).data.rejoin.code
  const rejoin1 = (await call('POST', '/api/spaces/rejoin-code', { token: a1.token })).data.rejoin.code
  if (loginOn) {
    // A가 사이 1에서 로그인하고, 고른 사이 2도 계정에 묶는다
    assert.match(await linkAccount(a1.token, uid(), `A계정${tag}`), /account=linked/)
    const r = await call('POST', '/api/account/link-device', { token: a1.token, body: { tokens: [a2.token] } })
    assert.deepEqual(r.data.results, [{ i: 0, result: 'linked' }])
  }

  // A는 자기 기기에서 두 사이를 모두 본다
  const mine = (await list([a1.token, a2.token])).data.items
  assert.deepEqual(mine.map((x) => x.partnerName), ['민준', '엄마'])

  const bAll = await everything(b.token)
  const cAll = await everything(cc.token)
  assert.equal(bAll.list.items.length, 1)
  assert.equal(cAll.list.items.length, 1)
  assertHidden('B', bAll, {
    '공간 id': a2.space.id,
    'A의 닉네임': '막내',
    '상대 닉네임': '엄마',
    관계: 'parent_child',
    '초대 코드': a2.space.inviteCode,
    '다시 초대 코드': rejoin2,
    'A의 답': `SEC-A2-${tag}`,
    'C의 답': `SEC-C-${tag}`,
    'A의 계정 이름': `A계정${tag}`,
  })
  assertHidden('C', cAll, {
    '공간 id': a1.space.id,
    'A의 닉네임': '하린',
    '상대 닉네임': '민준',
    관계: 'couple',
    '초대 코드': a1.space.inviteCode,
    '다시 초대 코드': rejoin1,
    'A의 답': `SEC-A1-${tag}`,
    'B의 답': `SEC-B-${tag}`,
    'A의 계정 이름': `A계정${tag}`,
  })

  // 알림(space_events): 각자 자기 사이에서 상대가 한 일만. 서로의 알림 id가 겹치지 않는다
  const bNotices = bAll.me.notices
  const cNotices = cAll.me.notices
  assert.ok(bNotices.some((n) => n.type === 'option_changed' && n.payload.option === 'dailyLimit'))
  assert.ok(!bNotices.some((n) => n.type === 'option_changed' && n.payload.option === 'faith'), 'B에게 사이 2의 옵션 변경이 보임')
  assert.ok(cNotices.some((n) => n.type === 'option_changed' && n.payload.option === 'faith'))
  assert.ok(!cNotices.some((n) => n.type === 'option_changed' && n.payload.option === 'dailyLimit'), 'C에게 사이 1의 옵션 변경이 보임')
  const bIds = new Set(bNotices.map((n) => n.id))
  assert.ok(!cNotices.some((n) => bIds.has(n.id)))
  // 상대에게 보이는 내 정보는 그 사이의 닉네임뿐
  assert.deepEqual(bAll.me.partner, { nickname: '하린' })
  assert.deepEqual(cAll.me.partner, { nickname: '막내' })
})

test('우편함 목록: 상태·최근 활동, 답 내용은 넣지 않음, 없는 토큰은 gone', async () => {
  const a = (await create('가', 'couple')).data
  let [item] = (await list([a.token])).data.items
  assert.equal(item.status, 'waiting_partner')
  assert.equal(item.partnerName, null)
  const b = (await join('나', a.space.inviteCode)).data
  ;[item] = (await list([a.token])).data.items
  assert.equal(item.status, 'new_card', '상대가 들어오고 첫 카드를 기다림')
  assert.equal(item.hasNews, true)

  const { card } = (await call('GET', '/api/cards/current', { token: a.token })).data
  const secret = `SEC-${uid()}`
  await answer(a.token, card.id, card.question, `${secret}-a`)
  assert.equal((await list([a.token])).data.items[0].status, 'waiting_answer')
  assert.equal((await list([b.token])).data.items[0].status, 'new_card')
  await answer(b.token, card.id, card.question, `${secret}-b`)
  const ready = (await list([a.token, b.token])).data
  assert.deepEqual(ready.items.map((x) => x.status), ['answers_ready', 'answers_ready'])
  assert.ok(!JSON.stringify(ready).includes(secret), '목록에 답 내용이 들어감')
  assert.ok(!JSON.stringify(ready).includes(card.question.text), '목록에 질문도 넣지 않음')
  await call('POST', `/api/cards/${card.id}/open`, { token: a.token })
  ;[item] = (await list([a.token])).data.items
  assert.equal(item.status, 'quiet')
  assert.equal(item.hasNews, false)
  assert.ok(item.lastActivityAt > 0)

  const mixed = (await list(['없는-토큰', a.token])).data.items
  assert.deepEqual(mixed[0], { i: 0, gone: true })
  assert.equal(mixed[1].i, 1)
})

test('한 기기 최대 5개: 만들기·들어가기·돌아가기 모두 막음, 같은 사이 반대편으로 들어가기 막음', async () => {
  const tokens = []
  for (let i = 0; i < 5; i++) {
    const r = await create(`나${i}`, 'couple', tokens)
    assert.equal(r.status, 201, `${i + 1}번째`)
    tokens.push(r.data.token)
  }
  const sixth = await create('여섯', 'couple', tokens)
  assert.equal(sixth.status, 409)
  assert.equal(sixth.data.error, 'SPACE_LIMIT')

  const other = (await create('남', 'married')).data
  assert.equal((await join('나', other.space.inviteCode, tokens)).data.error, 'SPACE_LIMIT')
  const key = (await call('GET', '/api/spaces/key-code', { token: other.token })).data.keyCode
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: key, deviceTokens: tokens } })).data.error, 'SPACE_LIMIT')
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: key, deviceTokens: tokens.slice(1) } })).status, 200, '4개면 됨')
  // 이미 가진 사이로 돌아가는 건 늘지 않음
  const myKey = (await call('GET', '/api/spaces/key-code', { token: tokens[0] })).data.keyCode
  assert.equal((await call('POST', '/api/spaces/return', { body: { code: myKey, deviceTokens: tokens } })).status, 200)

  // 내가 만든 사이에 같은 기기로 상대 자리에 들어가기
  const mine = (await create('혼자', 'couple')).data
  assert.equal((await join('또나', mine.space.inviteCode, [mine.token])).data.error, 'ALREADY_IN_SPACE')
})

test('계정: 고른 사이만 묶기, 새 사이는 자동으로 묶기, 다른 기기에서 전부 불러오기, 계정 최대 5개', needLogin, async () => {
  const s1 = (await create('일', 'couple')).data
  const s2 = (await create('이', 'married', [s1.token])).data
  const s3 = (await create('삼', 'couple', [s1.token, s2.token])).data
  const kakao = uid()
  assert.match(await linkAccount(s1.token, kakao), /account=linked/)
  // 로그인 직후 자동으로 묶지 않는다
  let items = (await list([s1.token, s2.token, s3.token])).data.items
  assert.deepEqual(items.map((x) => x.linked), [true, false, false])
  // 고른 것(s2)만 묶는다
  const r = await call('POST', '/api/account/link-device', { token: s1.token, body: { tokens: [s2.token] } })
  assert.deepEqual(r.data.results, [{ i: 0, result: 'linked' }])
  items = (await list([s1.token, s2.token, s3.token])).data.items
  assert.deepEqual(items.map((x) => x.linked), [true, true, false])
  // 묶이지 않은 토큰으로는 다른 사이를 묶을 수 없다
  assert.equal((await call('POST', '/api/account/link-device', { token: s3.token, body: { tokens: [s2.token] } })).status, 403)

  // 로그인한 기기에서 새로 만든 사이는 자동으로 계정에
  const s4 = (await create('사', 'parent_child', [s1.token, s2.token, s3.token])).data
  assert.equal((await list([s4.token])).data.items[0].linked, true)

  // 다른 기기: 같은 계정으로 불러오면 계정의 사이(s1, s2, s4)가 전부, 이미 가진 사이는 건너뜀
  const restore = async (deviceTokens) => {
    const back = new URL(await fakeLogin({ provider: 'kakao', accountId: kakao }))
    return (await call('POST', '/api/account/redeem', { body: { code: back.searchParams.get('code'), deviceTokens } })).data.tokens
  }
  const all = await restore([])
  assert.deepEqual(new Set(all.map((x) => x.spaceId)), new Set([s1.space.id, s2.space.id, s4.space.id]))
  const rest = await restore([s1.token])
  assert.deepEqual(new Set(rest.map((x) => x.spaceId)), new Set([s2.space.id, s4.space.id]))

  // 계정 5개(s1, s2, s4, s5, s6) → 다른 기기에서 묶인 토큰 하나만 있어도 새로 못 만듦
  for (const name of ['오', '육']) {
    const s = (await create(name, 'couple', [s1.token])).data
    assert.equal((await list([s.token])).data.items[0].linked, true)
  }
  assert.equal((await create('칠', 'couple', [all[0].token])).data.error, 'SPACE_LIMIT', '계정 기준 5개')
  // 계정이 5개면 다른 사이를 더 묶지 않음
  assert.match(await linkAccount((await create('따로', 'couple')).data.token, kakao), /account=limit/)
  const more = await call('POST', '/api/account/link-device', { token: s1.token, body: { tokens: [s3.token] } })
  assert.deepEqual(more.data.results, [{ i: 0, result: 'limit' }])
})

test('같은 사이의 상대가 같은 계정이면 묶지 않음', needLogin, async () => {
  const a = (await create('가', 'couple')).data
  const b = (await join('나', a.space.inviteCode)).data
  const kakao = uid()
  await linkAccount(b.token, kakao)
  const mine = (await create('다', 'couple')).data
  await linkAccount(mine.token, kakao) // 같은 계정의 다른 사이(같은 기기라고 가정)
  const r = await call('POST', '/api/account/link-device', { token: mine.token, body: { tokens: [a.token] } })
  assert.deepEqual(r.data.results, [{ i: 0, result: 'partner_account' }])
})
