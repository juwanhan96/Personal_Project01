import { useEffect, useState } from 'react'
import { loadProviders } from './account'

// 켜진 소셜 로그인 제공자 목록(불러오기 전에는 null)
export function useProviders() {
  const [providers, setProviders] = useState(null)
  useEffect(() => {
    let alive = true
    loadProviders().then((p) => alive && setProviders(p))
    return () => {
      alive = false
    }
  }, [])
  return providers
}
