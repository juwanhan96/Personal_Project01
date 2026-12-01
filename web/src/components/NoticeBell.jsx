import { useState } from 'react'
import { timeAgo } from '../lib/messages'
import { appNow } from '../lib/api'

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 20.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

// 머리글의 작은 종. 누르면 지난 알림(최근 3일)을 다시 볼 수 있다.
export default function NoticeBell({ items, unseen }) {
  const [open, setOpen] = useState(false)
  const now = appNow()
  return (
    <div className="bell">
      <button
        type="button"
        className="bell-button"
        aria-label={`알림${unseen ? ` ${unseen}개 새로 옴` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <BellIcon />
        {unseen > 0 && <span className="bell-badge">{unseen}</span>}
      </button>
      {open && (
        <>
          <div className="bell-backdrop" onClick={() => setOpen(false)} />
          <div className="bell-panel" role="dialog" aria-label="지난 알림">
            <p className="bell-title">지난 알림</p>
            {items.length === 0 ? (
              <p className="bell-empty">최근 3일 동안 온 알림이 없어요.</p>
            ) : (
              <ul className="bell-list">
                {items.map((n) => (
                  <li key={n.id}>
                    <p>{n.text}</p>
                    <span>{timeAgo(n.createdAt, now)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
