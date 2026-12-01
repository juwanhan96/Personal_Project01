import { useEffect, useState } from 'react'
import { loadMailbox, sortMailbox } from '../lib/mailbox'
import { RELATIONS } from '../lib/labels'
import { MAILBOX_COPY } from '../lib/messages'

// 우편함(여러 사이, 16단계): 사이가 2개 이상일 때 첫 화면.
// 상대 이름·관계·상태 목록. 새 카드·답장 도착이 있는 사이가 위, 그다음 최근 활동 순.
// 디자인 개편 전이라 기존 모양(선택지 버튼·칩)을 그대로 쓴다.
// onShrink(남은 수): 서버에 없는 토큰을 정리하고 나니 1개 이하가 된 경우
export default function MailboxScreen({ onOpen, onNew, onShrink, message, onCloseMessage }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    loadMailbox()
      .then((list) => {
        if (!alive) return
        if (list.length < 2) onShrink(list)
        else setItems(sortMailbox(list))
      })
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [onShrink])

  return (
    <div className="mailbox">
      <h1 className="form-title">{MAILBOX_COPY.title}</h1>
      <p className="field-help">{MAILBOX_COPY.help}</p>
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
            <button
              key={it.token}
              type="button"
              className={`choice${it.hasNews ? ' is-selected' : ''}`}
              onClick={() => onOpen(it.token)}
            >
              <span>
                <b>{it.partnerName ?? MAILBOX_COPY.waitingName}</b> <span className="chip">{RELATIONS[it.relation]}</span>
                {it.hasNews && <span className="chip chip-bonus"> ✉ </span>}
                <small className="choice-desc">
                  {MAILBOX_COPY.status[it.status]} · {MAILBOX_COPY.me(it.myNickname)}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="btn btn-secondary" onClick={onNew}>
        {MAILBOX_COPY.newSpace}
      </button>
    </div>
  )
}
