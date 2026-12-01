# 사이 · Sai

두 사람이 질문 카드 한 장으로 평소 꺼내기 어려운 이야기를 나누는 웹 서비스입니다.
커플·부부·부모와 성인 자녀가 공간을 만들고, 같은 카드에 각자 답한 뒤, 둘 다 제출하면 서로의 답을 열어 봅니다.

- 서비스: https://sai-us.juwanhan96.workers.dev
- 개발 기록: [docs/devlog](docs/devlog/README.md) (Velog 시리즈 「개인프로젝트01」)

## 할 수 있는 것

- 닉네임만으로 공간 만들기, 6자리 초대 코드로 상대 들어오기 (로그인 없이 시작)
- 하루 최대 N장 카드(새벽 4시 초기화), 카드마다 24시간, **둘 다 답해야 공개**(서버에서 검사)
- 대화 뒤 깊이 고르기(두 사람 중 낮은 쪽), 다음 대화에 남기는 속마음 카드, 하루 2장까지 보너스 카드
- 신앙 질문 옵션(기본은 빼기), 결혼 준비 중(두 사람 모두 동의해야 켜짐) 등 질문 방향 옵션
- 답변 기록과 30일 자동 삭제(매일 새벽 4시 Cron), 로그인해 저장한 카드는 보관
- 카카오·Google·네이버 간편 로그인(선택)으로 다른 기기에서 이어 보기, 다시 초대 코드·열쇠 코드로 돌아오기

## 기술

| 부분 | 사용 |
| --- | --- |
| 화면 | React 19 + Vite (SPA, 반응형), Cloudflare Workers 정적 파일 |
| API | Cloudflare Workers + Hono |
| DB | Cloudflare D1 (`api/migrations`) |
| 로그인 | 참여 토큰(헤더) + Better Auth(소셜 로그인만) |
| 질문 | `data/questions.json` (미리 쓴 질문, 운영 중 LLM 호출 없음) |

## 폴더

```
web/    화면 (React)
api/    API (Workers + Hono + D1), 테스트는 api/test
data/   질문 원본
docs/   질문 검토표, 질문 작성 지침, 개발 기록
```

## 로컬에서 실행 (Windows PowerShell)

```powershell
npm install
Copy-Item api\.dev.vars.example api\.dev.vars   # 비밀 값은 직접 채운다(커밋 금지)
npm run db:migrate:local -w api                 # 로컬 D1 만들기
npm run dev:api                                 # http://localhost:8787
npm run dev:web                                 # http://localhost:5173 (다른 터미널)
```

- 테스트: `npm run test -w api` (로컬 API가 켜져 있어야 함)
- 검사·빌드: `npm run lint -w web`, `npm run build -w web`
- 배포: `npm run deploy:api`, `npm run deploy:web` (wrangler 로그인 필요)

## 글꼴 라이선스

- Pretendard 1.3.9 — SIL Open Font License 1.1, © Kil Hyung-jin. npm `pretendard`로 자체 호스팅, 원문 `web/public/licenses/Pretendard-OFL.txt`
- Galmuri11 2.40.3 — SIL Open Font License 1.1, © Lee Minseo. npm `galmuri`로 자체 호스팅(Galmuri11 보통·굵게만), 원문 `web/public/licenses/Galmuri-OFL.md`
