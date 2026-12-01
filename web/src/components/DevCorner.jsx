import { useState } from 'react'
import { devTimeOffset, resetThisBrowser, setDevTimeOffset } from '../lib/devtools'
import { apiFetch } from '../lib/api'
import './DevCorner.css'

const HOUR = 60 * 60 * 1000

// 우편함 상태를 한 번에 만든다(내 차례 · 다음 엽서 열 수 있음 · 상대 차례 · 오늘은 여기까지 · 초대 기다림, 5개).
// 상대 쪽 토큰은 이 함수 안에서만 쓰고 기기에 저장하지 않는다. 이 브라우저의 사이 목록은 이 넷으로 바꾼다.
async function makeMailboxDemo() {
  const post = (path, body, token) => apiFetch(path, { method: 'POST', body, token })
  const answerBody = (q, text) => (q.type === 'choice' ? { choiceId: q.choices[0].id } : { text })
  async function pair(nickname, relation, partnerName) {
    const me = await post('/api/spaces', { nickname, relation, options: relation === 'parent_child' ? { adultChild: true } : {} })
    const partner = await post('/api/spaces/join', { inviteCode: me.space.inviteCode, nickname: partnerName })
    const { card } = await apiFetch('/api/cards/current', { token: me.token })
    return { me, partner, card }
  }
  // 1) 내 차례: 상대가 먼저 답함(답장 도착)
  const mine = await pair('하린', 'couple', '민준')
  await post(`/api/cards/${mine.card.id}/answers`, answerBody(mine.card.question, '민준의 답'), mine.partner.token)
  // 2) 상대 차례: 내가 답하고 기다림
  const theirs = await pair('막내', 'parent_child', '엄마')
  await post(`/api/cards/${theirs.card.id}/answers`, answerBody(theirs.card.question, '내 답'), theirs.me.token)
  // 3) 오늘은 여기까지: 하루 1장, 둘 다 답하고 열어봄
  const done = await pair('여보', 'married', '자기')
  await post('/api/dev/daily-limit', { limit: 1 }, done.me.token)
  await post(`/api/cards/${done.card.id}/answers`, answerBody(done.card.question, '내 답'), done.me.token)
  await post(`/api/cards/${done.card.id}/answers`, answerBody(done.card.question, '자기의 답'), done.partner.token)
  await post(`/api/cards/${done.card.id}/open`, {}, done.me.token)
  // 4) 다음 엽서를 열 수 있음(뜯어 둔 엽서): 하루 3장 중 1장, 둘 다 답하고 열어봄
  const next = await pair('나', 'couple', '너')
  await post(`/api/cards/${next.card.id}/answers`, answerBody(next.card.question, '내 답'), next.me.token)
  await post(`/api/cards/${next.card.id}/answers`, answerBody(next.card.question, '너의 답'), next.partner.token)
  await post(`/api/cards/${next.card.id}/open`, {}, next.me.token)
  // 5) 초대 기다림: 상대가 아직 안 들어옴
  const invite = await post('/api/spaces', { nickname: '딸', relation: 'parent_child', options: { adultChild: true } })
  const items = [mine.me, next.me, theirs.me, done.me, invite].map((x) => ({ token: x.token, spaceId: x.space.id }))
  localStorage.setItem('uri-spaces-v1', JSON.stringify({ items, current: null }))
}

function formatOffset(ms) {
  if (!ms) return '지금'
  const h = Math.round(ms / HOUR)
  return h % 24 === 0 ? `+${h / 24}일` : `+${h}시간`
}

// 개발 모드에서만 화면 구석에 작게 뜨는 도구 (App에서 import.meta.env.DEV일 때만 그린다)
export default function DevCorner() {
  const [open, setOpen] = useState(false)
  const offset = devTimeOffset()

  function shift(ms) {
    setDevTimeOffset(ms === 0 ? 0 : offset + ms)
    window.location.reload()
  }

  // 매일 정리 작업(Cron: 30일 지난 답 지우기, 답하지 않은 보너스 카드 정리)을 지금 시각(이동한 시각) 기준으로 실행
  async function purge() {
    try {
      const r = await apiFetch('/api/dev/purge', { method: 'POST' })
      window.alert(`정리 작업 완료: 지운 답 ${r.purgedAnswers}개, 지운 보너스 카드 ${r.removedBonusCards}장`)
      window.location.reload()
    } catch (e) {
      window.alert(e.message)
    }
  }

  function reset() {
    if (!window.confirm('이 브라우저에 저장된 공간·토큰 정보를 지우고 시작 화면으로 돌아갈까요?\n(서버의 공간은 지워지지 않아요)')) return
    resetThisBrowser()
    window.location.assign(window.location.pathname)
  }

  async function mailboxDemo() {
    if (!window.confirm('이 브라우저의 사이 목록을 우편함 상태 5가지(내 차례·다음 엽서·상대 차례·오늘은 여기까지·초대 기다림)로 바꿀까요?')) return
    try {
      await makeMailboxDemo()
      window.location.assign(window.location.pathname)
    } catch (e) {
      window.alert(e.message)
    }
  }

  return (
    <div className="dev-corner">
      {open && (
        <div className="dev-panel">
          <p className="dev-title">개발 모드</p>
          <button type="button" onClick={reset}>
            이 브라우저 초기화
          </button>
          <button type="button" onClick={mailboxDemo}>
            우편함 상태 만들기
          </button>
          <p className="dev-title">시각 이동 · {formatOffset(offset)}</p>
          <div className="dev-row">
            <button type="button" onClick={() => shift(HOUR)}>
              +1시간
            </button>
            <button type="button" onClick={() => shift(24 * HOUR)}>
              +1일
            </button>
            <button type="button" onClick={() => shift(0)} disabled={!offset}>
              되돌리기
            </button>
          </div>
          <button type="button" onClick={() => shift(30 * 24 * HOUR)}>
            +30일
          </button>
          <button type="button" onClick={purge}>
            정리 작업 실행(30일 삭제)
          </button>
        </div>
      )}
      <button type="button" className={`dev-toggle${offset ? ' is-shifted' : ''}`} onClick={() => setOpen(!open)} aria-label="개발 도구">
        {offset ? `DEV ${formatOffset(offset)}` : 'DEV'}
      </button>
    </div>
  )
}
