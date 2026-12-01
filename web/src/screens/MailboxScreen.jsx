import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { loadMailbox, sortMailbox } from '../lib/mailbox'
import { RELATIONS } from '../lib/labels'
import { MAILBOX_COPY, spaceTitle } from '../lib/messages'
import { PixelArt } from '../components/pixel/Pixel'
import HeartProfile from '../components/pixel/HeartProfile'
import PostcardProgress from '../components/pixel/PostcardProgress'
import { sealRows, stampRows } from '../lib/pixels'

const NEW_STAMP = stampRows('heart')
const WAIT_SEAL = sealRows('g', 'k')

const LIMIT = 5

// 박스 모양: 서버 목록 응답의 상태 기준 (17단계: 엽서 콘셉트)
// - mine   내 차례(새 엽서 / 답장 도착): 우표가 붙은 새 엽서. 진한 테두리 + 연한 분홍 배경 + 글자 뱃지
// - next   다음 엽서를 열 수 있음(중간 단계): 뜯어 둔 엽서. 얇은 테라코타 테두리, 위쪽 절취선
// - calm   상대 차례 · 오늘은 여기까지: 봉인된 채 기다리는 엽서. 회색 테두리 + 작은 봉랍
// - invite 상대가 아직 안 들어옴: 아직 주소가 비어 있는 엽서. 회색 점선
// 회색 상태도 글자는 흐리게 하지 않는다(테두리·배경만 차분하게).
function tone(status) {
  if (MAILBOX_COPY.badge[status]) return 'mine'
  if (status === 'can_open') return 'next'
  return status === 'waiting_partner' ? 'invite' : 'calm'
}

function PencilIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

// 박스 하나. 연필을 누르면 그 자리에서 별칭 입력(12자, 엔터 저장, Esc 취소, 비우고 저장하면 기본값).
// 연필은 박스 열기 버튼과 따로라 눌러도 사이 안으로 들어가지 않는다.
function MailboxRow({ item, onOpen, onAlias }) {
  const relation = RELATIONS[item.relation]
  const title = spaceTitle(item.alias, item.partnerName, relation)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(item.alias ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const t = tone(item.status)

  function start() {
    setValue(item.alias ?? '')
    setError(null)
    setEditing(true)
  }

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const me = await apiFetch('/api/spaces/me', { method: 'PATCH', token: item.token, body: { alias: value } })
      onAlias(item.token, me.member.alias)
      setEditing(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className={`mailbox-row is-${t}`}>
        <form className="mailbox-edit" onSubmit={save}>
          <input
            type="text"
            value={value}
            maxLength={12}
            autoFocus
            aria-label={MAILBOX_COPY.editAlias}
            placeholder={MAILBOX_COPY.aliasPlaceholder(spaceTitle(null, item.partnerName, relation))}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          />
          <button type="submit" className="btn btn-small btn-primary" disabled={busy}>
            {MAILBOX_COPY.aliasSave}
          </button>
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => setEditing(false)}>
            {MAILBOX_COPY.aliasCancel}
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      </div>
    )
  }

  const badge = MAILBOX_COPY.badge[item.status]
  const status = MAILBOX_COPY.status[item.status]?.(item.partnerName)
  return (
    <div className={`mailbox-row is-${t}`}>
      <button type="button" className="mailbox-open" onClick={() => onOpen(item.token)}>
        <HeartProfile relation={item.relation} size={40} />
        <span className="mailbox-main">
        <span className="mailbox-name">
          <b>{title}</b>
          {item.alias && <span className="chip">{relation}</span>}
          {badge && <span className="mailbox-badge">{badge}</span>}
        </span>
        <span className="mailbox-meta">{[status, MAILBOX_COPY.me(item.myNickname)].filter(Boolean).join(' · ')}</span>
        <PostcardProgress storyCount={item.storyCount ?? 0} small />
        </span>
        {t === 'mine' && (
          <span className="mailbox-mark">
            <PixelArt rows={NEW_STAMP} scale={3} />
          </span>
        )}
        {t === 'calm' && (
          <span className="mailbox-mark">
            <PixelArt rows={WAIT_SEAL} scale={2} />
          </span>
        )}
      </button>
      <button type="button" className="mailbox-pencil" aria-label={MAILBOX_COPY.editAlias} onClick={start}>
        <PencilIcon />
      </button>
    </div>
  )
}

// 우편함(여러 사이, 16단계) = 홈. 사이가 2개 이상이면 앱을 열 때 첫 화면, 사이 안에서는 [‹ 우편함]으로 온다.
// - 머리글: 왼쪽 '사이' 로고, 오른쪽 [계정](계정에 묶인 사이가 있을 때) / [로그인]
// - 목록: 별칭(없으면 "상대 닉네임 · 관계")·상태. 내 차례가 위, 그다음 최근 활동 순
// - 아래: [+ 새 사이 만들기] [초대 코드로 들어가기], 5개가 꽉 차면 버튼 대신 안내
// onEmpty: 서버에 없는 토큰을 정리하고 나니 사이가 하나도 없을 때
// onLogin(token): 로그인(이 사이를 계정에 연결하고, 돌아오면 다른 사이도 묶을지 묻는다)
// onAccount(token): 계정 창(token = 계정에 묶인 사이)
export default function MailboxScreen({ onOpen, onCreate, onJoin, onEmpty, onLogin, onAccount, message, onCloseMessage }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    loadMailbox()
      .then((list) => {
        if (!alive) return
        if (list.length === 0) onEmpty()
        else setItems(sortMailbox(list))
      })
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [onEmpty])

  // 별칭을 바꿔도 순서는 그대로 두고 그 박스만 바꾼다
  const setAlias = (token, alias) => setItems((prev) => prev.map((x) => (x.token === token ? { ...x, alias } : x)))

  const linked = items?.find((x) => x.linked)
  const full = (items?.length ?? 0) >= LIMIT

  return (
    <>
      <header className="space-header mailbox-header">
        <p className="mailbox-logo gm gm-24">{MAILBOX_COPY.logo}</p>
        {items &&
          (linked ? (
            <button type="button" className="btn-ghost" onClick={() => onAccount(linked.token)}>
              {MAILBOX_COPY.account}
            </button>
          ) : (
            <button type="button" className="btn-header-login" onClick={() => onLogin(items[0].token)}>
              {MAILBOX_COPY.login}
            </button>
          ))}
      </header>
      <main className="screen screen-mailbox">
        <div className="screen-body">
          <div className="mailbox">
            <h1 className="form-title">{MAILBOX_COPY.title}</h1>
            {message && (
              <div className="notice-card account-result" role="status">
                <p>{message}</p>
                <button type="button" className="notice-close" aria-label="알림 닫기" onClick={onCloseMessage}>
                  ×
                </button>
              </div>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {!items && !error && <p className="empty">{MAILBOX_COPY.loading}</p>}
            {items && (
              <div className="stack">
                {items.map((it) => (
                  <MailboxRow key={it.token} item={it} onOpen={onOpen} onAlias={setAlias} />
                ))}
              </div>
            )}
            {items &&
              (full ? (
                <p className="notice">{MAILBOX_COPY.full}</p>
              ) : (
                <div className="stack">
                  <button type="button" className="btn btn-primary" onClick={onCreate}>
                    {MAILBOX_COPY.newSpace}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onJoin}>
                    {MAILBOX_COPY.join}
                  </button>
                </div>
              ))}
          </div>
        </div>
      </main>
    </>
  )
}
