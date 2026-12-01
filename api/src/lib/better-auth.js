// Better Auth: 소셜 로그인(OAuth)만 맡는다. 서비스의 신원은 참여 토큰(members)이고,
// 로그인에 성공한 계정(user.id)을 members.user_id에 연결한다(routes/account.js).
// 키와 Secret은 코드에 두지 않는다: 로컬은 api/.dev.vars, 배포는 `wrangler secret put`.
import { betterAuth } from 'better-auth'

// 설정된(Client ID가 있는) 제공자만 켠다. 화면도 이 목록을 보고 버튼을 보여 준다.
export function enabledProviders(env) {
  return ['kakao', 'google', 'naver'].filter((p) => env[`${p.toUpperCase()}_CLIENT_ID`])
}

export function makeAuth(env) {
  const socialProviders = {}
  if (env.KAKAO_CLIENT_ID) {
    socialProviders.kakao = {
      clientId: env.KAKAO_CLIENT_ID,
      clientSecret: env.KAKAO_CLIENT_SECRET,
      // 카카오는 닉네임만 받는다(이메일·프로필 사진 동의를 요청하지 않음)
      disableDefaultScope: true,
      scope: ['profile_nickname'],
      // Better Auth는 계정마다 이메일이 필요하다. 이메일을 받지 않으므로 카카오 회원번호로
      // 실제로는 메일이 가지 않는 내부용 주소를 만든다(.invalid는 쓰이지 않도록 예약된 도메인).
      mapProfileToUser: (profile) => ({
        email: `kakao-${profile.id}@users.sai.invalid`,
        emailVerified: false,
        image: undefined,
      }),
    }
  }
  if (env.GOOGLE_CLIENT_ID) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: 'select_account',
    }
  }
  if (env.NAVER_CLIENT_ID) {
    socialProviders.naver = {
      clientId: env.NAVER_CLIENT_ID,
      clientSecret: env.NAVER_CLIENT_SECRET,
      // 이메일 동의를 받지 않으면 네이버 회원번호로 내부용 주소를 만든다(카카오와 같은 방식)
      mapProfileToUser: (profile) =>
        profile.response?.email ? {} : { email: `naver-${profile.response?.id}@users.sai.invalid`, emailVerified: false },
    }
  }
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL, // API 주소. 콜백: {BETTER_AUTH_URL}/api/auth/callback/{kakao|google|naver}
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: [env.BETTER_AUTH_URL, env.WEB_URL].filter(Boolean),
    socialProviders,
  })
}
