import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { ACCOUNT_COPY, MAILBOX_COPY } from '../lib/messages'
import { LogoutControl } from './AccountPanels'

// 우편함 머리글의 [계정]: 연결된 계정과 [로그아웃](이 기기의 모든 사이)
// token: 계정에 묶인 사이 하나의 토큰
export default function AccountSheet({ token, onLeft, onClose }) {
  const [account, setAccount] = useState(null)
  useEffect(() => {
    apiFetch('/api/account/me', { token })
      .then(setAccount)
      .catch(() => setAccount({ linked: true }))
  }, [token])

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={MAILBOX_COPY.account} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{MAILBOX_COPY.account}</h2>
          <button type="button" className="notice-close" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        {account && <p className="account-linked">✓ {ACCOUNT_COPY.linkedAs(account.provider, account.name)}</p>}
        <div className="choices leave">
          <LogoutControl token={token} onLeft={onLeft} />
        </div>
      </div>
    </div>
  )
}
