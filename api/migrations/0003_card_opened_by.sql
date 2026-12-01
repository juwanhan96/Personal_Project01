-- [다음 카드 열기]를 누른 사람. 상대 화면에 "OO님이 다음 카드를 열었어요"를 보여 주기 위해 기록한다.
-- 그날 첫 카드(새벽 4시 자동 도착)는 NULL.
ALTER TABLE cards ADD COLUMN opened_by TEXT REFERENCES members(id) ON DELETE SET NULL;
