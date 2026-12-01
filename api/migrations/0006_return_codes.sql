-- 쓰던 공간으로 돌아가기 (12단계 실사용 점검에서 추가)
-- 1) 다시 초대 코드: 공간에 있는 사람이 '상대 자리'에 다시 들어올 코드를 만든다.
--    자리마다 지금 유효한 코드는 하나(새로 만들면 예전 코드는 바로 무효), 한 번 쓰면 끝, 7일 뒤 만료.
--    들어오면 그 자리의 예전 기기 토큰은 모두 끊는다.
CREATE TABLE rejoin_codes (
  member_id   TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE, -- 다시 들어올 자리
  code        TEXT NOT NULL UNIQUE,
  created_by  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);

-- 2) 열쇠 코드: 사람마다 하나(예비). 두 사람 모두 접속을 잃었을 때 쓴다.
--    본인 옵션에서만 보이므로 원문을 저장한다(처음 볼 때 만든다).
ALTER TABLE members ADD COLUMN key_code TEXT;
CREATE UNIQUE INDEX members_key_code ON members (key_code);

-- 3) 잘못된 코드를 계속 넣는 시도 막기: 접속한 곳(IP)마다 일정 시간 안의 실패 횟수
CREATE TABLE code_attempts (
  bucket        TEXT PRIMARY KEY,
  fails         INTEGER NOT NULL,
  window_start  INTEGER NOT NULL
);
