-- 12단계 간편 로그인 (카카오·구글·네이버, Better Auth)
-- 서비스의 신원은 지금처럼 '참여 토큰(members)'이다. Better Auth는 소셜 로그인(OAuth)만 맡고,
-- 로그인에 성공하면 그 계정(user.id)을 members.user_id에 연결해 비회원 기록을 그대로 잇는다.

-- ── Better Auth 기본 테이블 (better-auth 1.7 core schema, 이름·칸은 Better Auth 기본값 그대로)
CREATE TABLE "user" (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,   -- 카카오는 이메일을 받지 않으므로 회원번호로 만든 내부용 주소(…@users.sai.invalid)
  emailVerified INTEGER NOT NULL,
  image         TEXT,
  createdAt     DATE NOT NULL,
  updatedAt     DATE NOT NULL
);

CREATE TABLE session (
  id         TEXT PRIMARY KEY,
  expiresAt  DATE NOT NULL,
  token      TEXT NOT NULL UNIQUE,
  createdAt  DATE NOT NULL,
  updatedAt  DATE NOT NULL,
  ipAddress  TEXT,
  userAgent  TEXT,
  userId     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX session_userId ON session (userId);

CREATE TABLE account (
  id                    TEXT PRIMARY KEY,
  accountId             TEXT NOT NULL,     -- 제공자 쪽 회원번호
  providerId            TEXT NOT NULL,     -- kakao / google / naver
  userId                TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  accessToken           TEXT,
  refreshToken          TEXT,
  idToken               TEXT,
  accessTokenExpiresAt  DATE,
  refreshTokenExpiresAt DATE,
  scope                 TEXT,
  password              TEXT,
  createdAt             DATE NOT NULL,
  updatedAt             DATE NOT NULL
);
CREATE INDEX account_userId ON account (userId);

CREATE TABLE verification (
  id          TEXT PRIMARY KEY,
  identifier  TEXT NOT NULL,
  value       TEXT NOT NULL,
  expiresAt   DATE NOT NULL,
  createdAt   DATE NOT NULL,
  updatedAt   DATE NOT NULL
);
CREATE INDEX verification_identifier ON verification (identifier);

-- ── 다른 기기에서 로그인하면 그 기기용 참여 토큰을 하나 더 발급한다(기존 기기는 그대로)
CREATE TABLE member_tokens (
  token_hash  TEXT PRIMARY KEY,
  member_id   TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL
);
CREATE INDEX member_tokens_member ON member_tokens (member_id);

-- ── 로그인 중계: 화면 → (카카오/구글) → API → 화면 사이를 잇는 짧은 일회용 표
-- kind 'link'    : 지금 기기의 참여 정보를 로그인한 계정에 연결
-- kind 'restore' : 다른 기기에서 로그인해 내 공간 불러오기
-- kind 'code'    : 화면으로 돌아갈 때 주소에 담는 일회용 코드(토큰 대신). 화면이 이 코드로 새 토큰을 받는다
CREATE TABLE auth_handoffs (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('link', 'restore', 'code')),
  member_id   TEXT REFERENCES members(id) ON DELETE CASCADE,
  user_id     TEXT,
  created_at  INTEGER NOT NULL,
  used_at     INTEGER
);
