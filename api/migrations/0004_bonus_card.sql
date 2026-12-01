-- 보너스 카드: 오늘 카드를 다 쓴 뒤 [조금 더 이야기 나눠 볼까요?]로 받는 카드(하루 2장까지).
-- 하루 N장에 세지 않고, 단계 계산에도 넣지 않으며, 답하지 않으면 다음 날 새벽 4시에 조용히 사라진다.
ALTER TABLE cards ADD COLUMN is_bonus INTEGER NOT NULL DEFAULT 0;
