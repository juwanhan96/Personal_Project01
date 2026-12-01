import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from './lib/api'
import { clearToken, getToken, setToken } from './lib/session'
import { INVITE_COPY } from './lib/messages'
import StartScreen from './screens/StartScreen'
import CreateSpaceScreen from './screens/CreateSpaceScreen'
import JoinScreen from './screens/JoinScreen'
import CardScreen from './screens/CardScreen'
import SpaceHeader from './components/SpaceHeader'
import InvitePanel from './components/InvitePanel'
import Notices from './components/Notices'
import OptionsSheet from './components/OptionsSheet'
import './App.css'

const DISMISSED_KEY = 'uri-dismissed-notices-v1'
const ME_POLL_MS = 20_000 // 상대가 들어왔는지, 옵션을 바꿨는지 확인하는 주기

// 초대 링크(?code=ABC234)로 들어온 경우 코드를 꺼내고 주소창에서는 지운다
function takeInviteCode() {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (code) window.history.replaceState(null, '', window.location.pathname)
  return code ?? ''
}

function readDismissed() {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY)) ?? []
  } catch {
    return []
  }
}

export default function App() {
  const [token, setTokenState] = useState(getToken)
  const [inviteCode] = useState(takeInviteCode)
  const [screen, setScreen] = useState(() => (getToken() ? 'main' : inviteCode ? 'join' : 'start'))
  const [me, setMe] = useState(null)
  const [justCreated, setJustCreated] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [optBusy, setOptBusy] = useState(false)
  const [optError, setOptError] = useState(null)
  const [dismissed, setDismissed] = useState(readDismissed)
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

  function dismiss(id) {
    const next = [...dismissed, id].slice(-50)
    setDismissed(next)
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
    } catch {
      // 무시
    }
  }

  if (screen === 'start') {
    return (
      <div className="app">
        <main className="screen screen-start">
          <div className="screen-body">
            <StartScreen onCreate={() => setScreen('create')} onJoin={() => setScreen('join')} />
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
      <SpaceHeader me={me.member} partner={me.partner} relation={me.space.relation} onOptions={() => setOptionsOpen(true)} />
      <main className="screen">
        <div className="screen-body">
          {!me.partner && <InvitePanel code={me.space.inviteCode} />}
          <Notices me={me} dismissed={dismissed} onDismiss={dismiss} onWedding={(on) => changeOptions({ wedding: on })} busy={optBusy} />
          <CardScreen token={token} partnerName={me.partner?.nickname} />
        </div>
      </main>
      {optionsOpen && (
        <OptionsSheet me={me} onChange={changeOptions} onClose={() => setOptionsOpen(false)} busy={optBusy} error={optError} />
      )}
    </div>
  )
}
