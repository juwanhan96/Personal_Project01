-- 우리 사이에 · 첫 스키마 (6단계)
-- 시각은 모두 Unix 밀리초(INTEGER). 테스트용 시각 주입(현재 시각 바꾸기)과 비교 계산을 쉽게 하려고.
-- id는 crypto.randomUUID() 문자열.
-- 질문 본문은 DB에 넣지 않는다. data/questions.json을 Worker에 함께 묶고 question_id로만 가리킨다.
-- "(n단계)" 표시는 그 단계에서 실제로 쓰기 시작하는 테이블·칸이다. 지금은 자리만 잡아 둔다.

-- ───────────── 공간과 두 사람 ─────────────

CREATE TABLE spaces (
  id                    TEXT PRIMARY KEY,
  relation              TEXT NOT NULL CHECK (relation IN ('couple', 'married', 'parent_child')),
  invite_code           TEXT NOT NULL UNIQUE,                 -- 6자리 초대 코드 (7단계)
  -- 질문 방향 옵션 (기본값 = 일반 사용자 기준)
  faith                 TEXT NOT NULL DEFAULT 'none' CHECK (faith IN ('both', 'one_side', 'none')),
  wedding               INTEGER NOT NULL DEFAULT 0,           -- 커플: 결혼 준비 중. 두 사람 모두 동의해야 1
  wedding_requested_by  TEXT,                                 -- "함께 켤까요?"를 보낸 사람(member id)
  wedding_on_at         INTEGER,                              -- 켜진 시각. 처음 3일 단계 제한 예외 계산 (8단계)
  kids                  INTEGER NOT NULL DEFAULT 0,           -- 부부: 자녀 있음
  diff_church           INTEGER NOT NULL DEFAULT 0,           -- 신앙 있음일 때 다른 교회
  -- 카드 규칙
  daily_limit           INTEGER NOT NULL DEFAULT 3 CHECK (daily_limit BETWEEN 1 AND 5),
  daily_limit_next      INTEGER CHECK (daily_limit_next BETWEEN 1 AND 5), -- 다음 날부터 적용할 값 (8단계)
  current_level         INTEGER NOT NULL DEFAULT 1 CHECK (current_level BETWEEN 1 AND 3),
  level_raised_on       TEXT,                                 -- 하루 한 단계 제한용, 'YYYY-MM-DD'(새벽 4시 기준) (8단계)
  auto_panorama         INTEGER NOT NULL DEFAULT 0,           -- "다음부터 묻지 않고 바로 만들기" (14단계)
  created_at            INTEGER NOT NULL
);

CREATE TABLE members (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  nickname    TEXT NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,  -- 기기에 저장한 토큰의 SHA-256. 토큰 원문은 저장하지 않는다
  user_id     TEXT,                  -- 소셜 로그인 계정 연결 (12단계, Better Auth user.id)
  joined_at   INTEGER NOT NULL
);
CREATE INDEX members_space ON members (space_id);

-- ───────────── 카드 = 질문 기록 ─────────────
-- 카드 한 줄이 곧 "질문 기록"이다: 어떤 질문을(question_id) 언제(arrived_at) 어떤 주제로(category) 나눴는지.
-- 답이 30일 뒤 지워져도 이 줄은 계속 남는다.

-- 속마음 카드: "다음 대화에 남기기" (9단계)
CREATE TABLE heart_notes (
  id            TEXT PRIMARY KEY,
  space_id      TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  author_id     TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  text          TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  used_card_id  TEXT              -- 카드로 열린 뒤에는 수정·삭제 불가
);
CREATE INDEX heart_notes_space ON heart_notes (space_id, used_card_id);

CREATE TABLE cards (
  id                TEXT PRIMARY KEY,
  space_id          TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  kind              TEXT NOT NULL CHECK (kind IN ('service', 'heart')),
  question_id       TEXT,             -- service 카드: data/questions.json의 id
  heart_note_id     TEXT REFERENCES heart_notes(id) ON DELETE SET NULL,
  heart_text        TEXT,             -- heart 카드: 열릴 때의 문구를 고정해 둔다
  level             INTEGER CHECK (level BETWEEN 1 AND 3), -- heart 카드는 NULL (어떤 단계로도 보지 않음)
  category          TEXT NOT NULL CHECK (category IN ('daily', 'faith', 'future', 'heart')),
  is_mixed          INTEGER NOT NULL DEFAULT 0, -- 하위 단계 섞기로 나온 카드 (8단계)
  arrived_at        INTEGER NOT NULL,
  closes_at         INTEGER NOT NULL,  -- arrived_at + 24시간
  both_answered_at  INTEGER,           -- 두 번째 답이 들어온 시각. 이 값이 있어야 서로의 답을 볼 수 있다
  CHECK ((kind = 'service' AND question_id IS NOT NULL AND level IS NOT NULL)
      OR (kind = 'heart' AND level IS NULL))
);
CREATE INDEX cards_space_arrived ON cards (space_id, arrived_at);

CREATE TABLE answers (
  id            TEXT PRIMARY KEY,
  card_id       TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  member_id     TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  -- 30일 뒤에도 남기는 칸 (질문 기록의 일부: 어떤 보기를 골랐는지)
  choice_id     TEXT,              -- 선택형 보기 id 또는 '__other'(직접 쓸게요). 주관식은 NULL
  -- 30일 뒤 지우는 칸 (10단계 Cron에서 NULL로 바꾸고 purged_at 기록)
  text          TEXT,              -- 주관식 답
  other_text    TEXT,              -- '직접 쓸게요'에 쓴 글
  note          TEXT,              -- 덧붙이기
  submitted_at  INTEGER NOT NULL,
  opened_at     INTEGER,           -- 이 사람이 [서로의 답 열어보기]를 누른 시각
  purged_at     INTEGER,
  UNIQUE (card_id, member_id)      -- 한 카드에 한 사람당 답 하나. 서버가 두 번 받지 않는다
);

-- 깊이 조절: "다음엔 어떤 이야기를 나눠볼까요?" (8단계)
CREATE TABLE depth_votes (
  card_id     TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  member_id   TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  choice      TEXT NOT NULL CHECK (choice IN ('lighter', 'same', 'deeper')),
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (card_id, member_id)
);

-- 로그인해서 저장한 기록: 30일 삭제에서 빠진다 (12단계)
CREATE TABLE saved_cards (
  member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  card_id    TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  saved_at   INTEGER NOT NULL,
  PRIMARY KEY (member_id, card_id)
);

-- ───────────── 파노라마 (14단계) ─────────────

CREATE TABLE panoramas (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL,          -- "N번째 이야기"의 N
  title       TEXT NOT NULL,
  mode        TEXT NOT NULL CHECK (mode IN ('auto', 'custom')), -- 이대로 만들기·자동 생성 / 직접 꾸미기
  segment_no  INTEGER,                   -- 이야기 길 구간 번호. "언제든 추가로 만들기"는 NULL
  created_by  TEXT REFERENCES members(id) ON DELETE SET NULL, -- NULL = 24시간 무응답 자동 생성
  period_start INTEGER NOT NULL,         -- 담긴 카드 중 가장 이른 도착 시각
  period_end   INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (space_id, seq)
);
-- 삭제는 두 사람 모두 가능하고 되돌릴 수 없으므로 DELETE로 지운다(숨김 표시 없음). 아래 표들도 함께 지워진다.

-- 파노라마에 담긴 정거장(카드) 하나. 질문·답을 그대로 옮겨 적는다.
-- 기록의 답은 30일 뒤 지워져도, 파노라마에 담긴 답은 파노라마와 함께 남는다(화면에 보이는 그대로이고 숨긴 사본이 아님).
CREATE TABLE panorama_items (
  panorama_id    TEXT NOT NULL REFERENCES panoramas(id) ON DELETE CASCADE,
  position       INTEGER NOT NULL,
  card_id        TEXT REFERENCES cards(id) ON DELETE SET NULL,
  category       TEXT NOT NULL,          -- 배경 장면: daily=카페, faith=교회, future=밤하늘, heart=별도
  question_text  TEXT NOT NULL,
  content        TEXT NOT NULL,          -- JSON: [{ nickname, choiceId, prop, text }] 고른 답만
  PRIMARY KEY (panorama_id, position)
);

-- 구간 완성 시 "파노라마를 만들까요?" 상태. 무응답이면 asked_at + 24시간에 Cron이 자동 생성
CREATE TABLE panorama_prompts (
  space_id        TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  segment_no      INTEGER NOT NULL,
  asked_at        INTEGER NOT NULL,
  decided_by      TEXT REFERENCES members(id) ON DELETE SET NULL, -- 먼저 누른 사람
  decision        TEXT CHECK (decision IN ('auto', 'custom')),
  panorama_id     TEXT REFERENCES panoramas(id) ON DELETE SET NULL,
  PRIMARY KEY (space_id, segment_no)
);

-- 공유 링크: 누구나 만들고 누구나 끈다. 끈 링크는 되살리지 않고 새 주소를 만든다
CREATE TABLE share_links (
  id            TEXT PRIMARY KEY,
  panorama_id   TEXT NOT NULL REFERENCES panoramas(id) ON DELETE CASCADE, -- 파노라마를 지우면 링크도 사라진다
  slug          TEXT NOT NULL UNIQUE,    -- 첫-번째-이야기-k7Qx9mT2vB4nR8wZ (무작위 16자 이상)
  name          TEXT NOT NULL,
  created_by    TEXT REFERENCES members(id) ON DELETE SET NULL,
  created_at    INTEGER NOT NULL,
  disabled_at   INTEGER,
  disabled_by   TEXT REFERENCES members(id) ON DELETE SET NULL
);
CREATE INDEX share_links_panorama ON share_links (panorama_id);

-- ───────────── 상대에게 알리기 ─────────────
-- "OO님이 옵션을 바꿨어요", "OO님이 이 링크를 껐어요" 같은 알림 (7·14단계)
CREATE TABLE space_events (
  id          TEXT PRIMARY KEY,
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  actor_id    TEXT REFERENCES members(id) ON DELETE SET NULL,
  type        TEXT NOT NULL,
  payload     TEXT,                      -- JSON
  created_at  INTEGER NOT NULL
);
CREATE INDEX space_events_space ON space_events (space_id, created_at);
