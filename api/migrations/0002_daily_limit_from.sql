-- 하루 카드 수 변경은 "다음 날부터" 적용한다(카드 규칙 1).
-- daily_limit_next를 언제부터 적용할지(새벽 4시 기준 날짜 'YYYY-MM-DD')를 기록한다.
ALTER TABLE spaces ADD COLUMN daily_limit_next_from TEXT;
