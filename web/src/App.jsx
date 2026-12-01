import { useEffect, useState } from 'react'
import { apiFetch } from './lib/api'
import './App.css'

function App() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    apiFetch('/api/health').then(setHealth).catch((e) => setError(e.message))
  }, [])

  return (
    <main className="page">
      <section className="card">
        <p className="eyebrow">질문 카드 한 장으로 시작하는 이야기</p>
        <h1>우리 사이에</h1>
        <p className="status">
          {error && `서버 연결 실패: ${error}`}
          {!error && !health && '서버에 연결하는 중…'}
          {health && `서버 연결 ✓ · DB ${health.db ? '연결 ✓' : '확인 필요'}`}
        </p>
      </section>
    </main>
  )
}

export default App
