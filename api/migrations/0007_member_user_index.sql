-- 여러 사이 (16단계): 한 계정에 여러 사이가 묶인다. 계정으로 사이를 찾는 일이 잦아져 인덱스를 둔다.
CREATE INDEX IF NOT EXISTS members_user_id ON members (user_id);
