import { useEffect, useState } from 'react'
import { loadProviders } from '../lib/account'
import { ACCOUNT_COPY, providerLogin } from '../lib/messages'

// 켜진 제공자(서버에 Client ID가 설정된 것)만 버튼으로 보여 준다. 순서: 카카오 → 구글 → 네이버
export default function LoginButtons({ onPick, disabled }) {
  const [providers, setProviders] = useState(null)
  useEffect(() => {
    let alive = true
    loadProviders().then((p) => alive && setProviders(p))
    return () => {
      alive = false
    }
  }, [])
  if (!providers) return null
  if (providers.length === 0) return <p className="hint">{ACCOUNT_COPY.noProviders}</p>
  return (
    <div className="login-buttons">
      {providers.map((p) => (
        <button key={p} type="button" className={`btn-login is-${p}`} disabled={disabled} onClick={() => onPick(p)}>
          {providerLogin(p)}
        </button>
      ))}
    </div>
  )
}
