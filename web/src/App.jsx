import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from './lib/api'
import { addSpace, getCurrent, getItems, removeToken, setCurrent, setSpaceId } from './lib/session'
import { logoutDevice, redeemAll, takeAccountResult, takeLeaveAfterLink } from './lib/account'
import { ACCOUNT_COPY, INVITE_COPY, LEAVE_COPY, RECORD_COPY, noticeText } from './lib/messages'
import StartScreen from './screens/StartScreen'
import CreateSpaceScreen from './screens/CreateSpaceScreen'
import JoinScreen from './screens/JoinScreen'
import CardScreen from './screens/CardScreen'
import RecordsScreen from './screens/RecordsScreen'
import ReturnScreen from './screens/ReturnScreen'
import MailboxScreen from './screens/MailboxScreen'
import LoginSheet from './components/LoginSheet'
import LoginNudge from './components/LoginNudge'
import LinkOthersSheet from './components/LinkOthersSheet'
import AccountSheet from './components/AccountSheet'
import MultiNudge from './components/MultiNudge'
import SpaceHeader from './components/SpaceHeader'
import InvitePanel from './components/InvitePanel'
import WeddingAsk from './components/WeddingAsk'
import NoticeToast from './components/NoticeToast'
import OptionsSheet from './components/OptionsSheet'
import './App.css'

const SEEN_KEY = 'uri-seen-notices-v1' // 한 줄 띠로 이미 보여 준 알림 (기기에만 저장)
const ME_POLL_MS = 20_000 // 상대가 들어왔는지, 옵션을 바꿨는지 확인하는 주기

// 주소에 실려 온 값(?code= 초대 링크, ?return= 다시 초대 링크)을 꺼내고 주소창에서는 지운다
function takeQuery(name) {
  const params = new URLSearchParams(window.location.search)
  const v = params.get(name)
  if (v) window.history.replaceState(null, '', window.location.pathname)
  return v ?? ''
}

function isReload() {
  try {
    return performance.getEntriesByType('navigation')[0]?.type === 'reload'
  } catch {
    return false
  }
}

// 페이지를 열 때 한 번만 읽는다(개발 모드에서 효과가 두 번 돌아도 같은 값).
// 로그인하고 돌아온 결과(/?account=…&code=…)를 먼저 읽는다: code가 초대 코드로 읽히지 않게.
const BOOT = (() => {
  const account = takeAccountResult()
  const leaveAfterLink = takeLeaveAfterLink() && account?.result === 'linked' // [카카오로 연결하고 나가기]
  return { account, leaveAfterLink, invite: takeQuery('code'), returnCode: takeQuery('return'), reload: isReload() }
})()

// 첫 화면 (여러 사이, 16단계)
// - 사이 0개: 시작 화면(초대·다시 초대 링크면 그 화면)
// - 사이 1개: 바로 오늘의 카드
// - 사이 2개 이상: 우편함. 단, 로그인하러 다녀왔거나 새로고침했으면 보던 사이로
function firstView() {
  const items = getItems()
  const current = getCurrent()
  if (BOOT.account?.result === 'restore' && BOOT.account.code) return { screen: 'restoring', token: current }
  if (BOOT.leaveAfterLink && current) return { screen: 'leaving', token: current }
  if (BOOT.returnCode) return { screen: 'return', token: null }
  if (BOOT.invite) return { screen: 'join', token: null }
  if (items.length === 0) return { screen: 'start', token: null }
  if (items.length === 1) return { screen: 'main', token: items[0].token }
  if ((BOOT.account || BOOT.reload) && current) return { screen: 'main', token: current }
  return { screen: 'mailbox', token: null }
}

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) ?? []
  } catch {
    return []
  }
}

const FIRST = firstView()

export default function App() {
  const [token, setTokenState] = useState(FIRST.token)
  const [screen, setScreen] = useState(FIRST.screen)
  const [spaceCount, setSpaceCount] = useState(() => getItems().length)
  const accountResult = BOOT.account
  const [inviteCode, setInviteCode] = useState(BOOT.invite) // 초대 링크로 온 코드(한 번 쓰면 비움)
  const [accountMessage, setAccountMessage] = useState(() =>
    accountResult && accountResult.result !== 'restore' && !BOOT.leaveAfterLink
      ? (ACCOUNT_COPY.result[accountResult.result] ?? ACCOUNT_COPY.result.error)
      : null,
  )
  // 시작 화면·우편함에 보여 줄 안내(나간 뒤, 접속이 끊겼을 때). keyCode는 [그냥 나가기] 뒤에만
  const [startInfo, setStartInfo] = useState(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginToken, setLoginToken] = useState(null) // 우편함에서 로그인: 이 사이를 계정에 연결
  const [accountToken, setAccountToken] = useState(null) // 우편함의 [계정] 창
  const [otherNews, setOtherNews] = useState(false) // 지금 보는 사이 말고 다른 사이에 새 카드·답장(점만 표시)
  // 로그인 직후 한 번: "이 기기의 다른 사이도 계정에 묶을까요?"
  const [askLinkOthers, setAskLinkOthers] = useState(() => accountResult?.result === 'linked' && !BOOT.leaveAfterLink)
  const [multiNudge, setMultiNudge] = useState(false) // 비회원이 두 번째 사이를 만들었을 때
  const [me, setMe] = useState(null)
  const [justCreated, setJustCreated] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  // card = 오늘의 카드, records = 기록. 계정을 연결하고 돌아오면 기록 화면(저장하러 갔던 곳)으로
  const [tab, setTab] = useState(() => (accountResult?.result === 'linked' ? 'records' : 'card'))
  const [optBusy, setOptBusy] = useState(false)
  const [optError, setOptError] = useState(null)
  const [seen, setSeen] = useState(readSeen)
  const [loadError, setLoadError] = useState(null)

  const syncCount = () => setSpaceCount(getItems().length)

  // 사이 하나를 연다(우편함에서 고르거나, 남은 사이가 하나일 때)
  const openSpace = useCallback((t) => {
    setCurrent(t)
    setTokenState(t)
    setMe(null)
    setTab('card')
    setOptionsOpen(false)
    setJustCreated(false)
    setScreen('main')
  }, [])

  // 사이가 줄어든 뒤(나가기·로그아웃·접속 끊김): 남은 수에 맞는 첫 화면으로
  const goHome = useCallback(
    (info) => {
      const items = getItems()
      setSpaceCount(items.length)
      setMe(null)
      setOptionsOpen(false)
      setTab('card')
      if (items.length === 1) {
        setStartInfo(null)
        setAccountMessage(info?.message ?? null)
        openSpace(items[0].token)
        return
      }
      setTokenState(null)
      setAccountMessage(null)
      setStartInfo(info)
      setScreen(items.length === 0 ? 'start' : 'mailbox')
    },
    [openSpace],
  )

  // 다른 기기에서 불러오기: 일회용 코드를 계정에 묶인 사이마다 이 기기용 토큰으로 바꿔 기기에 더한다.
  // 코드는 한 번만 쓸 수 있으므로, 개발 모드에서 효과가 두 번 돌아도 한 번만 바꾼다.
  const redeemedRef = useRef(false)
  useEffect(() => {
    if (screen !== 'restoring' || redeemedRef.current) return
    redeemedRef.current = true
    redeemAll(accountResult.code)
      .then((tokens) => {
        for (const t of tokens) addSpace(t.token, t.spaceId, { makeCurrent: false })
        const items = getItems()
        setSpaceCount(items.length)
        if (items.length === 0) {
          setStartInfo({ message: ACCOUNT_COPY.result.none })
          setScreen('start')
          return
        }
        setAskLinkOthers(true) // 이 기기에 계정에 묶이지 않은 사이가 있으면 묻는다
        if (items.length === 1) openSpace(items[0].token)
        else setScreen('mailbox')
      })
      .catch(() => goHome({ message: ACCOUNT_COPY.result.error }))
  }, [screen, accountResult, openSpace, goHome])

  const fetchMe = useCallback(async () => {
    try {
      const data = await apiFetch('/api/spaces/me', { token })
      setSpaceId(token, data.space.id)
      setMe(data)
      setLoadError(null)
    } catch (e) {
      if (e.status === 401) {
        // 서버에 없는 토큰이면 이 사이만 기기에서 지운다(다른 기기에서 '다시 초대 코드'로 들어와 이 기기가 끊긴 경우 등)
        removeToken(token)
        goHome({ message: LEAVE_COPY.cutOff })
      } else {
        setLoadError(e.message)
      }
    }
  }, [token, goHome])

  // 내 정보는 처음 한 번 + 주기적으로, 화면에 다시 돌아왔을 때 다시 받는다
  useEffect(() => {
    if (!token || screen !== 'main') return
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
  }, [token, screen, fetchMe])

  // 다른 사이 소식 점: 이 기기의 다른 사이 토큰으로만 묻는다(기기 주인에게만 가는 응답, 상대에게는 가지 않음)
  useEffect(() => {
    if (!token || screen !== 'main') return
    let alive = true
    const tick = async () => {
      const others = getItems()
        .map((x) => x.token)
        .filter((t) => t !== token)
      if (others.length === 0) return alive && setOtherNews(false)
      try {
        const { items } = await apiFetch('/api/spaces/list', { method: 'POST', body: { tokens: others } })
        if (alive) setOtherNews(items.some((x) => x.hasNews))
      } catch {
        // 점은 보조 표시라 실패해도 조용히 넘어간다
      }
    }
    tick()
    const t = setInterval(tick, ME_POLL_MS)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [token, screen])

  // [카카오로 연결하고 나가기]: 연결하고 돌아왔으면 이 사이에서 나간다(한 번만)
  const leftRef = useRef(false)
  useEffect(() => {
    if (screen !== 'leaving' || leftRef.current) return
    leftRef.current = true
    logoutDevice(token).then(() => {
      removeToken(token)
      goHome({ message: LEAVE_COPY.afterLinkLeave })
    })
  }, [screen, token, goHome])

  // 새 사이를 만들었거나 들어왔을 때
  function enter(data, created) {
    const before = getItems().length
    addSpace(data.token, data.space.id)
    syncCount()
    setStartInfo(null)
    setAccountMessage(null)
    setTokenState(data.token)
    // 만든 직후는 초대 코드 화면을 바로 그리고, 들어간 경우는 상대 정보까지 받아서 그린다(제목이 '기다리는 중'으로 잠깐 보이지 않게)
    setMe(created ? { member: data.member, partner: null, space: data.space, notices: [] } : null)
    setTab('card')
    setJustCreated(created)
    if (created && before >= 1) setMultiNudge(true) // 두 번째(이상) 사이: 비회원이면 한 번 권유
    setScreen('main')
  }

  // 만들기·초대 코드·돌아가기 화면에서 뒤로: 사이가 있으면 우편함, 없으면 시작 화면
  function backFromForm() {
    setScreen(getItems().length > 0 ? 'mailbox' : 'start')
  }

  // 초대 링크를 열었는데 이 기기가 이미 그 사이에 있으면 그 사이로
  const openExisting = useCallback((index) => {
    const item = getItems()[index]
    if (item) openSpace(item.token)
  }, [openSpace])

  function goMailbox() {
    setOptionsOpen(false)
    setAccountMessage(null)
    setStartInfo(null)
    setScreen('mailbox')
  }

  // 우편함에서 정리하고 나니 사이가 하나도 없음
  const onMailboxEmpty = useCallback(() => {
    setSpaceCount(0)
    setScreen('start')
  }, [])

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

  const closeLinkOthers = useCallback(() => setAskLinkOthers(false), [])
  const linkOthersSheet = askLinkOthers && (
    <LinkOthersSheet
      onClose={closeLinkOthers}
      onDone={(message) => {
        setAskLinkOthers(false)
        if (screen === 'mailbox') setStartInfo({ message })
        else setAccountMessage(message)
      }}
    />
  )

  // 상대가 한 일(최근 3일, 최신순)을 문구로. 아직 띠로 보지 않은 것 중 가장 오래된 것부터 하나씩 띄운다.
  const notices = (me?.notices ?? [])
    .map((n) => ({ id: n.id, createdAt: n.createdAt, text: noticeText(n, me.partner?.nickname) }))
    .filter((n) => n.text)
  const unseen = notices.filter((n) => !seen.includes(n.id))
  const toast = unseen.at(-1) ?? null

  if (screen === 'restoring' || screen === 'leaving') {
    return (
      <div className="app">
        <main className="screen">
          <div className="screen-body">
            <p className="empty">{screen === 'leaving' ? '이 사이에서 나가는 중이에요…' : '쓰던 사이를 불러오는 중이에요…'}</p>
          </div>
        </main>
      </div>
    )
  }

  if (screen === 'mailbox') {
    return (
      <div className="app">
        <MailboxScreen
          onOpen={openSpace}
          onCreate={() => setScreen('create')}
          onJoin={() => {
            setInviteCode('')
            setScreen('join')
          }}
          onEmpty={onMailboxEmpty}
          onLogin={(t) => {
            setCurrent(t)
            setLoginToken(t)
          }}
          onAccount={setAccountToken}
          message={startInfo?.message}
          onCloseMessage={() => setStartInfo(null)}
        />
        {loginToken && <LoginSheet token={loginToken} onClose={() => setLoginToken(null)} />}
        {accountToken && (
          <AccountSheet
            token={accountToken}
            onClose={() => setAccountToken(null)}
            onLeft={(info) => {
              setAccountToken(null)
              goHome(info)
            }}
          />
        )}
        {linkOthersSheet}
      </div>
    )
  }

  if (screen === 'start') {
    return (
      <div className="app">
        <main className="screen screen-start">
          <div className="screen-body">
            <StartScreen
              onCreate={() => setScreen('create')}
              onJoin={() => setScreen('join')}
              onReturn={() => setScreen('return')}
              message={startInfo?.message ?? accountMessage}
              keyCode={startInfo?.keyCode}
            />
          </div>
        </main>
      </div>
    )
  }

  if (screen === 'create' || screen === 'join' || screen === 'return') {
    const back = backFromForm
    const hasSpaces = spaceCount > 0
    const backLabel = hasSpaces ? '← 우편함' : '← 처음으로'
    return (
      <div className="app">
        <main className="screen screen-form">
          <div className="screen-body">
            {screen === 'create' ? (
              <CreateSpaceScreen onDone={(d) => enter(d, true)} onBack={back} backLabel={backLabel} />
            ) : screen === 'return' ? (
              <ReturnScreen initialCode={BOOT.returnCode} onDone={(d) => enter(d, false)} onBack={back} backLabel={backLabel} />
            ) : (
              <JoinScreen
                initialCode={inviteCode}
                onDone={(d) => enter(d, false)}
                onBack={back}
                onOpenExisting={openExisting}
                backLabel={backLabel}
                hasSpaces={hasSpaces}
              />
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
        {linkOthersSheet}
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
                첫 엽서 보러 가기
              </button>
              <p className="hint">상대가 들어오기 전에 먼저 답해 둘 수 있어요.</p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const linked = Boolean(me.account?.linked)
  return (
    <div className="app">
      <SpaceHeader
        alias={me.member.alias}
        partner={me.partner}
        relation={me.space.relation}
        onOptions={() => setOptionsOpen(true)}
        onRecords={() => setTab(tab === 'records' ? 'card' : 'records')}
        recordsOn={tab === 'records'}
        notices={notices}
        unseen={unseen.length}
        onLogin={linked ? null : () => setLoginOpen(true)}
        onMailbox={goMailbox}
        otherNews={otherNews}
        storyCount={me.storyCount ?? 0}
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
          {multiNudge && me.account && !linked && <MultiNudge onLogin={() => setLoginOpen(true)} />}
          {!me.partner && <InvitePanel code={me.space.inviteCode} />}
          {me.space.options.weddingRequest === 'partner' && (
            <WeddingAsk partnerName={me.partner?.nickname} onAnswer={(on) => changeOptions({ wedding: on })} busy={optBusy} />
          )}
          {tab === 'records' ? (
            <RecordsScreen key={token} token={token} onBack={() => setTab('card')} />
          ) : (
            <>
              <CardScreen
                key={token}
                token={token}
                spaceId={me.space.id}
                partnerName={me.partner?.nickname}
                myName={me.member.nickname}
                storyCount={me.storyCount ?? 0}
              />
              {!linked && <LoginNudge token={token} />}
              <button type="button" className="story-link" onClick={() => setTab('records')}>
                ♥ {RECORD_COPY.homeLink(me.storyCount ?? 0)} →
              </button>
            </>
          )}
        </div>
      </main>
      {optionsOpen && (
        <OptionsSheet
          me={me}
          token={token}
          onChange={changeOptions}
          onMe={setMe}
          onLogin={() => {
            setOptionsOpen(false)
            setLoginOpen(true)
          }}
          onLeft={goHome}
          onClose={() => setOptionsOpen(false)}
          busy={optBusy}
          error={optError}
        />
      )}
      {loginOpen && <LoginSheet token={token} onClose={() => setLoginOpen(false)} />}
      {linkOthersSheet}
    </div>
  )
}
