-- Cupom pessoal: quando preenchido, só essa conta pode usar.
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users;
