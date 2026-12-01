-- 사이 별칭 (16단계 보완): 사이마다 내가 붙이는 이름. 나에게만 보이고 상대에게는 절대 보내지 않는다.
-- 사람(member) 단위로 저장해서 로그인하면 다른 기기에서도 같은 별칭이 보인다. NULL이면 기본 "상대 닉네임 · 관계".
ALTER TABLE members ADD COLUMN alias TEXT;
