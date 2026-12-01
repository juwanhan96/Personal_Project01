import { useProviders } from '../lib/useProviders'
import { ACCOUNT_COPY, PROVIDER_LABELS } from '../lib/messages'

// 카카오 공식 말풍선 심볼(#000000). 카카오 디자인 가이드: 컨테이너 #FEE500, 심볼 #000000, 레이블 #000000 85%,
// 심볼 없는 버튼은 쓰지 않는다. 카카오디벨로퍼스 [도구] > [리소스 다운로드] > [카카오 로그인]의 심볼과 같은 모양.
export function KakaoSymbol() {
  return (
    <svg className="login-symbol" width="18" height="18" viewBox="0 0 18 18" aria-hidden focusable="false">
      <path
        fill="#000000"
        d="M9 1.5C4.58 1.5 1 4.32 1 7.8c0 2.24 1.49 4.21 3.73 5.33-.16.58-.6 2.18-.69 2.52-.11.43.16.42.33.31.14-.09 2.17-1.47 3.04-2.07.52.08 1.05.12 1.59.12 4.42 0 8-2.82 8-6.3S13.42 1.5 9 1.5Z"
      />
    </svg>
  )
}

// Google 공식 'G' 로고(4색, 변형 금지). Google 로그인 브랜딩 가이드의 버튼 모양을 따른다.
export function GoogleG() {
  return (
    <svg className="login-symbol" width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

// 네이버 'N' 심볼(흰색, 비율·모양 변형 금지). 네이버 로그인 BI: 바탕 NAVER Green #03C75A, 흰 N 로고, 레이블 흰색.
// 네이버 디벨로퍼스 공식 리소스로 바꿀 때는 이 컴포넌트만 공식 파일(<img>)로 교체한다.
export function NaverN() {
  return (
    <svg className="login-symbol is-naver-n" width="14" height="14" viewBox="0 0 20 20" aria-hidden focusable="false">
      <path fill="#FFFFFF" d="M13.56 10.7 6.17 0H0v20h6.44V9.3L13.83 20H20V0h-6.44z" />
    </svg>
  )
}

// 실제 소셜 로그인 버튼(공식 모양). label로 카카오 문구를 상황에 맞게 바꿀 수 있다("카카오로 계속하기" 등).
export function ProviderButton({ provider, onClick, disabled, label, small = false }) {
  return (
    <button
      type="button"
      className={`btn-login is-${provider}${small ? ' is-small' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      {provider === 'kakao' && <KakaoSymbol />}
      {provider === 'google' && <GoogleG />}
      {provider === 'naver' && <NaverN />}
      <span className="login-label">{label ?? PROVIDER_LABELS[provider]}</span>
    </button>
  )
}

// 켜진 제공자(서버에 Client ID가 설정된 것)만 보여 준다. 순서: 카카오 → 구글 → 네이버.
// 세 버튼은 같은 크기·같은 폭·같은 간격으로 둬서 어느 하나가 덜 눈에 띄지 않게 한다.
// 네이버는 '개발중'(검수 전)이라 등록한 테스트 아이디만 로그인되므로 작게 알린다.
export default function LoginButtons({ onPick, disabled }) {
  const providers = useProviders()
  if (!providers) return null
  if (providers.length === 0) return <p className="hint">{ACCOUNT_COPY.noProviders}</p>
  return (
    <div className="login-buttons">
      {providers.map((p) => (
        <ProviderButton key={p} provider={p} disabled={disabled} onClick={() => onPick(p)} />
      ))}
      {providers.includes('naver') && <p className="login-note">{ACCOUNT_COPY.naverNote}</p>}
    </div>
  )
}
