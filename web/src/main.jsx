import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './index.css'
import App from './App.jsx'

// 개발 모드에서만 불러오는 구석 도구(이 브라우저 초기화, 시각 이동).
// 배포 빌드에서는 import.meta.env.DEV가 false라 이 파일과 스타일이 아예 만들어지지 않는다.
const DevCorner = import.meta.env.DEV ? lazy(() => import('./components/DevCorner.jsx')) : null

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {DevCorner && (
      <Suspense fallback={null}>
        <DevCorner />
      </Suspense>
    )}
  </StrictMode>,
)
