import { useEffect, useState } from 'react'
import { loadMailbox, sortMailbox } from '../lib/mailbox'
import { RELATIONS } from '../lib/labels'
import { MAILBOX_COPY, spaceTitle } from '../lib/messages'

const LIMIT = 5

// 우편함(여러 사이, 16단계) = 홈. 사이가 2개 이상이면 앱을 열 때 첫 화면, 사이 안에서는 [‹ 우편함]으로 온다.
// - 머리글: 왼쪽 '사이' 로고, 오른쪽 [계정](계정에 묶인 사이가 있을 때) / [로그인]
// - 목록: 별칭(없으면 "상대 닉네임 · 관계")·상태. 새 카드·답장 도착이 위, 그다음 최근 활동 순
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

  const linked = items?.find((x) => x.linked)
  const full = (items?.length ?? 0) >= LIMIT

  return (
    <>
      <header className="space-header mailbox-header">
        <p className="mailbox-logo">{MAILBOX_COPY.logo}</p>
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
      <main className="screen">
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
                  <button key={it.token} type="button" className={`choice${it.hasNews ? ' is-selected' : ''}`} onClick={() => onOpen(it.token)}>
                    <span>
                      <b>{spaceTitle(it.alias, it.partnerName, RELATIONS[it.relation])}</b>
                      {it.alias && <span className="chip">{RELATIONS[it.relation]}</span>}
                      {it.hasNews && <span className="chip chip-bonus"> ✉ </span>}
                      <small className="choice-desc">
                        {MAILBOX_COPY.status[it.status]} · {MAILBOX_COPY.me(it.myNickname)}
                      </small>
                    </span>
                  </button>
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
