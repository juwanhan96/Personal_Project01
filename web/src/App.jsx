import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from './lib/api'
import { clearToken, getToken, setToken } from './lib/session'
import { takeAccountResult } from './lib/account'
import { ACCOUNT_COPY, INVITE_COPY, RECORD_COPY, noticeText } from './lib/messages'
import StartScreen from './screens/StartScreen'
import CreateSpaceScreen from './screens/CreateSpaceScreen'
import JoinScreen from './screens/JoinScreen'
import CardScreen from './screens/CardScreen'
import RecordsScreen from './screens/RecordsScreen'
import SpaceHeader from './components/SpaceHeader'
import InvitePanel from './components/InvitePanel'
import WeddingAsk from './components/WeddingAsk'
import NoticeToast from './components/NoticeToast'
import OptionsSheet from './components/OptionsSheet'
import './App.css'

const SEEN_KEY = 'uri-seen-notices-v1' // 한 줄 띠로 이미 보여 준 알림 (기기에만 저장)
const ME_POLL_MS = 20_000 // 상대가 들어왔는지, 옵션을 바꿨는지 확인하는 주기

// 초대 링크(?code=ABC234)로 들어온 경우 코드를 꺼내고 주소창에서는 지운다
function takeInviteCode() {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (code) window.history.replaceState(null, '', window.location.pathname)
  return code ?? ''
}

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) ?? []
  } catch {
    return []
  }
}

export default function App() {
  const [token, setTokenState] = useState(getToken)
  // 로그인하고 돌아온 결과(/?account=…&code=…)를 먼저 읽는다. code가 초대 코드로 읽히지 않게 초대 코드보다 먼저.
  const [accountResult] = useState(takeAccountResult)
  const [inviteCode] = useState(takeInviteCode)
  const restoring = !getToken() && accountResult?.result === 'restore' && accountResult.code
  const [screen, setScreen] = useState(() => (getToken() ? 'main' : restoring ? 'restoring' : inviteCode ? 'join' : 'start'))
  const [accountMessage, setAccountMessage] = useState(() =>
    accountResult && accountResult.result !== 'restore' ? (ACCOUNT_COPY.result[accountResult.result] ?? ACCOUNT_COPY.result.error) : null,
  )
  const [me, setMe] = useState(null)
  const [justCreated, setJustCreated] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  // card = 오늘의 카드, records = 기록. 계정을 연결하고 돌아오면 기록 화면(저장하러 갔던 곳)으로
  const [tab, setTab] = useState(() => (accountResult?.result === 'linked' ? 'records' : 'card'))

  // 다른 기기에서 불러오기: 일회용 코드를 이 기기용 참여 토큰으로 바꾼다.
  // 코드는 한 번만 쓸 수 있으므로, 개발 모드에서 효과가 두 번 돌아도 한 번만 바꾼다.
  const redeemedRef = useRef(false)
  useEffect(() => {
    if (!restoring || redeemedRef.current) return
    redeemedRef.current = true
    apiFetch('/api/account/redeem', { method: 'POST', body: { code: accountResult.code } })
      .then(({ token: t }) => {
        setToken(t)
        setTokenState(t)
        setScreen('main')
      })
      .catch(() => {
        setAccountMessage(ACCOUNT_COPY.result.error)
        setScreen('start')
      })
  }, [restoring, accountResult])
  const [optBusy, setOptBusy] = useState(false)
  const [optError, setOptError] = useState(null)
  const [seen, setSeen] = useState(readSeen)
  const [loadError, setLoadError] = useState(null)

  const fetchMe = useCallback(async () => {
    try {
      setMe(await apiFetch('/api/spaces/me', { token }))
      setLoadError(null)
    } catch (e) {
      if (e.status === 401) {
        // 서버에 없는 토큰이면 처음 화면으로
        clearToken()
        setTokenState(null)
        setScreen('start')
      } else {
        setLoadError(e.message)
      }
    }
  }, [token])

  // 내 정보는 처음 한 번 + 주기적으로, 화면에 다시 돌아왔을 때 다시 받는다
  useEffect(() => {
    if (!token) return
    let alive = true
    const tick = () => alive && fetchMe()
    tick()
    const t = setInterval(tick, ME_POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [token, fetchMe])

  function enter(data, created) {
    setToken(data.token)
    setTokenState(data.token)
    setMe({ member: data.member, partner: null, space: data.space, notices: [] })
    setJustCreated(created)
    setScreen('main')
  }

  async function changeOptions(patch) {
    setOptBusy(true)
    setOptError(null)
    try {
      setMe(await apiFetch('/api/spaces/options', { method: 'PATCH', token, body: patch }))
    } catch (e) {
      setOptError(e.message)
    } finally {
      setOptBusy(false)
    }
  }

  // 한 줄 띠로 보여 준 알림을 '봄'으로 기록한다
  const markSeen = useCallback((id) => {
    setSeen((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id].slice(-100)
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next))
      } catch {
        // 무시
      }
      return next
    })
  }, [])

  // 상대가 한 일(최근 3일, 최신순)을 문구로. 아직 띠로 보지 않은 것 중 가장 오래된 것부터 하나씩 띄운다.
  const notices = (me?.notices ?? [])
    .map((n) => ({ id: n.id, createdAt: n.createdAt, text: noticeText(n, me.partner?.nickname) }))
    .filter((n) => n.text)
  const unseen = notices.filter((n) => !seen.includes(n.id))
  const toast = unseen.at(-1) ?? null

  if (screen === 'restoring') {
    return (
      <div className="app">
        <main className="screen">
          <div className="screen-body">
            <p className="empty">쓰던 공간을 불러오는 중이에요…</p>
          </div>
        </main>
      </div>
    )
  }

  if (screen === 'start') {
    return (
      <div className="app">
        <main className="screen screen-start">
          <div className="screen-body">
            <StartScreen onCreate={() => setScreen('create')} onJoin={() => setScreen('join')} message={accountMessage} />
          </div>
        </main>
      </div>
    )
  }

  if (screen === 'create' || screen === 'join') {
    return (
      <div className="app">
        <main className="screen screen-form">
          <div className="screen-body">
            {screen === 'create' ? (
              <CreateSpaceScreen onDone={(d) => enter(d, true)} onBack={() => setScreen('start')} />
            ) : (
              <JoinScreen initialCode={inviteCode} onDone={(d) => enter(d, false)} onBack={() => setScreen('start')} />
            )}
          </div>
        </main>
      </div>
    )
  }

  // main
  if (!me) {
    return (
      <div className="app">
        <main className="screen">
          <div className="screen-body">
            <p className="empty">{loadError ?? '불러오는 중이에요…'}</p>
          </div>
        </main>
      </div>
    )
  }

  // 공간을 막 만든 직후: 초대 코드를 크게 보여 준다
  if (justCreated && !me.partner) {
    return (
      <div className="app">
        <main className="screen">
          <div className="screen-body">
            <div className="created">
              <h1 className="form-title">{INVITE_COPY.title}</h1>
              <p className="field-help">{INVITE_COPY.help}</p>
              <InvitePanel code={me.space.inviteCode} big />
              <button type="button" className="btn btn-primary" onClick={() => setJustCreated(false)}>
                첫 카드 보러 가기
              </button>
              <p className="hint">상대가 들어오기 전에 먼저 답해 둘 수 있어요.</p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <SpaceHeader
        me={me.member}
        partner={me.partner}
        relation={me.space.relation}
        onOptions={() => setOptionsOpen(true)}
        onRecords={() => setTab(tab === 'records' ? 'card' : 'records')}
        recordsOn={tab === 'records'}
        notices={notices}
        unseen={unseen.length}
      />
      <NoticeToast notice={toast} onDone={markSeen} />
      <main className="screen">
        <div className="screen-body">
          {accountMessage && (
            <div className="notice-card account-result" role="status">
              <p>{accountMessage}</p>
              <button type="button" className="notice-close" aria-label="알림 닫기" onClick={() => setAccountMessage(null)}>
                ×
              </button>
            </div>
          )}
          {!me.partner && <InvitePanel code={me.space.inviteCode} />}
          {me.space.options.weddingRequest === 'partner' && (
            <WeddingAsk partnerName={me.partner?.nickname} onAnswer={(on) => changeOptions({ wedding: on })} busy={optBusy} />
          )}
          {tab === 'records' ? (
            <RecordsScreen token={token} onBack={() => setTab('card')} />
          ) : (
            <>
              <CardScreen token={token} partnerName={me.partner?.nickname} />
              <button type="button" className="story-link" onClick={() => setTab('records')}>
                ♥ {RECORD_COPY.homeLink(me.storyCount ?? 0)} →
              </button>
            </>
          )}
        </div>
      </main>
      {optionsOpen && (
        <OptionsSheet me={me} onChange={changeOptions} onClose={() => setOptionsOpen(false)} busy={optBusy} error={optError} />
      )}
    </div>
  )
}
