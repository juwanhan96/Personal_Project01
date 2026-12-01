// 로컬 API 흐름 테스트. 먼저 `npm run dev:api`(DEV_TOOLS=1)로 서버를 켠 뒤 실행한다.
//   npm run test -w api
// 다른 주소로 돌리려면 API_BASE 환경 변수를 준다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787'
const questions = JSON.parse(readFileSync(new URL('../../data/questions.json', import.meta.url), 'utf8')).questions
const byId = new Map(questions.map((q) => [q.id, q]))

async function call(method, path, { token, body, now } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(now ? { 'X-Debug-Now': String(now) } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, data: await res.json() }
}

async function testSpace(relation = 'couple', now) {
  const { status, data } = await call('POST', '/api/dev/test-space', { body: { relation }, now })
  assert.equal(status, 201)
  return data
}

async function choiceCard(token) {
  const { status, data } = await call('POST', '/api/dev/next-card', { token, body: { type: 'choice' } })
  assert.equal(status, 201)
  return data.card
}

test('서버와 DB가 살아 있다', async () => {
  const { data } = await call('GET', '/api/health')
  assert.deepEqual([data.ok, data.db], [true, true])
})

test('공간 만들기: 닉네임·관계를 검사하고 토큰을 준다', async () => {
  assert.equal((await call('POST', '/api/spaces', { body: { relation: 'couple' } })).status, 400)
  assert.equal((await call('POST', '/api/spaces', { body: { nickname: '하나', relation: 'friend' } })).status, 400)
  const { status, data } = await call('POST', '/api/spaces', { body: { nickname: '  하나  ', relation: 'married' } })
  assert.equal(status, 201)
  assert.match(data.space.inviteCode, /^[A-Z2-9]{6}$/)
  assert.equal(data.member.nickname, '하나')
  assert.equal(data.space.options.faith, 'none') // 기본값: 신앙 질문 빼기
  const me = await call('GET', '/api/spaces/me', { token: data.token })
  assert.equal(me.status, 200)
  assert.equal(me.data.partner, null)
})

test('초대 코드로 들어오기: 없는 코드 404, 세 번째 사람 409 (소문자도 받음)', async () => {
  const { space } = await testSpace()
  assert.equal((await call('POST', '/api/spaces/join', { body: { inviteCode: 'ZZZZZZ', nickname: '셋' } })).status, 404)
  const full = await call('POST', '/api/spaces/join', { body: { inviteCode: space.inviteCode.toLowerCase(), nickname: '셋' } })
  assert.equal(full.status, 409)
})

test('토큰이 없거나 틀리면 401', async () => {
  assert.equal((await call('GET', '/api/cards/current')).status, 401)
  assert.equal((await call('GET', '/api/cards/current', { token: 'wrong' })).status, 401)
})

test('★ 공개 조건: 두 사람 모두 제출하고, 열어보기를 누른 사람에게만 상대 답이 간다', async () => {
  const { tokens } = await testSpace()
  const card = await choiceCard(tokens.me)
  const q = byId.get(card.question.id)
  const url = `/api/cards/${card.id}`

  // 둘이 같은 카드를 본다
  assert.equal((await call('GET', url, { token: tokens.partner })).data.card.id, card.id)

  // 나만 제출
  const mine = await call('POST', `${url}/answers`, {
    token: tokens.me,
    body: { choiceId: '__other', otherText: '둘이 시장 구경', note: '맛있는 거 먹자' },
  })
  assert.equal(mine.status, 201)
  assert.equal(mine.data.me.answer.otherText, '둘이 시장 구경')
  assert.equal(mine.data.partner.submitted, false)

  // 상대 화면: 내가 제출했다는 사실만, 내용은 없음
  const p1 = await call('GET', url, { token: tokens.partner })
  assert.equal(p1.data.partner.submitted, true)
  assert.equal(p1.data.partner.answer, null)
  assert.ok(!JSON.stringify(p1.data).includes('둘이 시장 구경'), '응답 어디에도 상대 답 내용이 없어야 한다')

  // 한 사람만 냈을 때 열어보기는 서버가 거절
  const early = await call('POST', `${url}/open`, { token: tokens.me })
  assert.equal(early.status, 403)
  assert.equal(early.data.error, 'NOT_BOTH_ANSWERED')

  // 두 번 제출은 거절
  assert.equal((await call('POST', `${url}/answers`, { token: tokens.me, body: { choiceId: q.choices[0].id } })).status, 409)

  // 상대도 제출 → 둘 다 답함
  const theirs = await call('POST', `${url}/answers`, { token: tokens.partner, body: { choiceId: q.choices[0].id } })
  assert.equal(theirs.data.card.status, 'answered')
  // 아직 열어보기를 누르지 않았으면 상대 답은 오지 않는다
  assert.equal(theirs.data.partner.answer, null)

  // 상대가 열어봄 → 내 답이 보인다
  const opened = await call('POST', `${url}/open`, { token: tokens.partner })
  assert.equal(opened.status, 200)
  assert.equal(opened.data.partner.answer.otherText, '둘이 시장 구경')
  assert.equal(opened.data.partner.answer.note, '맛있는 거 먹자')

  // 나는 아직 안 열었으니 여전히 안 보이고, 열면 보인다
  assert.equal((await call('GET', url, { token: tokens.me })).data.partner.answer, null)
  const meOpened = await call('POST', `${url}/open`, { token: tokens.me })
  assert.equal(meOpened.data.partner.answer.choiceId, q.choices[0].id)
})

test('답 검사: 빈 답, 없는 보기, 직접 쓸게요 빈칸은 400', async () => {
  const { tokens } = await testSpace()
  const card = await choiceCard(tokens.me)
  const url = `/api/cards/${card.id}/answers`
  for (const body of [{}, { choiceId: 'nope' }, { choiceId: '__other', otherText: '   ' }]) {
    const r = await call('POST', url, { token: tokens.me, body })
    assert.equal(r.status, 400, JSON.stringify(body))
  }
  const text = (await call('POST', '/api/dev/next-card', { token: tokens.me, body: { type: 'text' } })).data.card
  assert.equal((await call('POST', `/api/cards/${text.id}/answers`, { token: tokens.me, body: { text: '  ' } })).status, 400)
  assert.equal((await call('POST', `/api/cards/${text.id}/answers`, { token: tokens.me, body: { text: '저녁 산책' } })).status, 201)
})

test('24시간이 지나면 답할 수 없다 (X-Debug-Now로 시각 주입)', async () => {
  const { tokens } = await testSpace()
  const card = await choiceCard(tokens.me)
  const later = card.arrivedAt + 24 * 60 * 60 * 1000
  const view = await call('GET', `/api/cards/${card.id}`, { token: tokens.me, now: later })
  assert.equal(view.data.card.status, 'closed')
  const r = await call('POST', `/api/cards/${card.id}/answers`, {
    token: tokens.me,
    now: later,
    body: { choiceId: byId.get(card.question.id).choices[0].id },
  })
  assert.equal(r.status, 410)
})

test('다른 공간의 카드는 볼 수도 답할 수도 없다', async () => {
  const a = await testSpace()
  const b = await testSpace()
  const card = await choiceCard(a.tokens.me)
  assert.equal((await call('GET', `/api/cards/${card.id}`, { token: b.tokens.me })).status, 404)
  assert.equal((await call('POST', `/api/cards/${card.id}/open`, { token: b.tokens.me })).status, 404)
})

test('기본 옵션 공간에는 태그 붙은 질문(신앙·결혼·자녀)이 나오지 않고, 관계에 맞는 질문만 나온다', async () => {
  for (const relation of ['couple', 'married', 'parent_child']) {
    const { tokens } = await testSpace(relation)
    for (const level of [1, 2, 3]) {
      assert.equal((await call('POST', '/api/dev/level', { token: tokens.me, body: { level } })).status, 200)
      for (let i = 0; i < 5; i++) {
        const { data } = await call('POST', '/api/dev/next-card', { token: tokens.me })
        const q = byId.get(data.card.question.id)
        assert.deepEqual(q.tags, [], `${relation} ${q.id}`)
        assert.ok(q.relations.includes(relation), `${relation} ${q.id}`)
        assert.equal(q.level, level)
      }
    }
  }
})

test('공간 만들기 옵션: 관계에 맞는 옵션만 반영, 결혼 준비 중은 요청으로만 남는다', async () => {
  const married = await call('POST', '/api/spaces', {
    body: { nickname: '하나', relation: 'married', options: { faith: 'both', diffChurch: true, kids: true, wedding: true } },
  })
  assert.deepEqual(married.data.space.options, { faith: 'both', diffChurch: true, kids: true, wedding: false, weddingRequest: null })

  const couple = await call('POST', '/api/spaces', {
    body: { nickname: '둘', relation: 'couple', options: { faith: 'one_side', diffChurch: true, kids: true, wedding: true } },
  })
  // 한 사람만 신앙 → 같은 교회 옵션 무시, 커플 → 자녀 옵션 무시, 결혼 준비 중은 켜지지 않고 요청만
  assert.deepEqual(couple.data.space.options, { faith: 'one_side', diffChurch: false, kids: false, wedding: false, weddingRequest: 'me' })

  // 상대가 들어오면 "상대가 보낸 요청"으로 보이고, 만든 사람에게는 들어왔다는 알림
  const joined = await call('POST', '/api/spaces/join', { body: { inviteCode: couple.data.space.inviteCode, nickname: '셋' } })
  assert.equal(joined.data.space.options.weddingRequest, 'partner')
  const creator = await call('GET', '/api/spaces/me', { token: couple.data.token })
  assert.equal(creator.data.partner.nickname, '셋')
  assert.equal(creator.data.notices[0].type, 'partner_joined')
})

test('결혼 준비 중: 두 사람 모두 동의해야 켜지고, 끄기는 한 사람만 해도 바로 꺼진다', async () => {
  const { tokens } = await testSpace('couple')
  const opt = (token, body) => call('PATCH', '/api/spaces/options', { token, body })

  let r = await opt(tokens.me, { wedding: true })
  assert.equal(r.data.space.options.wedding, false)
  assert.equal(r.data.space.options.weddingRequest, 'me')

  // 내가 한 번 더 눌러도 켜지지 않는다
  r = await opt(tokens.me, { wedding: true })
  assert.equal(r.data.space.options.wedding, false)

  // 상대 화면: 요청이 보이고 알림이 있다
  r = await call('GET', '/api/spaces/me', { token: tokens.partner })
  assert.equal(r.data.space.options.weddingRequest, 'partner')
  assert.equal(r.data.notices[0].type, 'wedding_requested')

  // 상대가 동의 → 켜짐
  r = await opt(tokens.partner, { wedding: true })
  assert.equal(r.data.space.options.wedding, true)
  assert.equal(r.data.space.options.weddingRequest, null)

  // 한 사람이 끄면 바로 꺼짐
  r = await opt(tokens.me, { wedding: false })
  assert.equal(r.data.space.options.wedding, false)
  r = await call('GET', '/api/spaces/me', { token: tokens.partner })
  assert.equal(r.data.notices[0].type, 'wedding_off')

  // 받은 요청을 넘기면 요청만 조용히 사라지고, 요청한 사람에게 알림은 가지 않는다
  await opt(tokens.me, { wedding: true })
  const before = (await call('GET', '/api/spaces/me', { token: tokens.me })).data.notices.map((n) => n.id)
  r = await opt(tokens.partner, { wedding: false })
  assert.equal(r.data.space.options.weddingRequest, null)
  r = await call('GET', '/api/spaces/me', { token: tokens.me })
  assert.equal(r.data.space.options.weddingRequest, null)
  assert.deepEqual(r.data.notices.map((n) => n.id), before, '넘기기 전후로 요청한 사람에게 새 알림이 생기지 않아야 한다')
})

test('옵션 바꾸기: 누구나 바꿀 수 있고 상대에게 알림, 관계에 맞지 않는 옵션은 400', async () => {
  const { tokens } = await testSpace('married')
  let r = await call('PATCH', '/api/spaces/options', { token: tokens.partner, body: { faith: 'both', kids: true } })
  assert.equal(r.status, 200)
  assert.equal(r.data.space.options.faith, 'both')
  r = await call('GET', '/api/spaces/me', { token: tokens.me })
  const changed = r.data.notices.filter((n) => n.type === 'option_changed').map((n) => n.payload.option).sort()
  assert.deepEqual(changed, ['faith', 'kids'])
  assert.equal((await call('PATCH', '/api/spaces/options', { token: tokens.me, body: { wedding: true } })).status, 400)
  assert.equal((await call('PATCH', '/api/spaces/options', { token: tokens.me, body: { faith: 'maybe' } })).status, 400)

  // 다음 카드부터 적용: 신앙 '함께'인 부부 공간에서는 faith 태그 질문이 후보에 들어온다
  const seen = new Set()
  for (let i = 0; i < 25; i++) {
    const { data } = await call('POST', '/api/dev/next-card', { token: tokens.me })
    seen.add(data.card.question.id)
  }
  assert.ok([...seen].every((id) => byId.get(id).tags.every((t) => ['faith', 'kids'].includes(t))))
})

test('초대 코드 형식이 틀리면 400', async () => {
  assert.equal((await call('POST', '/api/spaces/join', { body: { inviteCode: 'ABC', nickname: '셋' } })).status, 400)
})

test('부모와 자녀: 자녀가 만 19세 이상이라는 확인이 없으면 만들 수 없다', async () => {
  const no = await call('POST', '/api/spaces', { body: { nickname: '엄마', relation: 'parent_child' } })
  assert.equal(no.status, 400)
  assert.equal(no.data.error, 'ADULT_CHILD_REQUIRED')
  const off = await call('POST', '/api/spaces', { body: { nickname: '엄마', relation: 'parent_child', options: { adultChild: false } } })
  assert.equal(off.status, 400)
  const ok = await call('POST', '/api/spaces', { body: { nickname: '엄마', relation: 'parent_child', options: { adultChild: true } } })
  assert.equal(ok.status, 201)
  // 다른 관계에는 필요 없다
  assert.equal((await call('POST', '/api/spaces', { body: { nickname: '하나', relation: 'couple' } })).status, 201)
})
