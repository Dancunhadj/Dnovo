-- Cupom pessoal: quando preenchido, só essa conta pode usar.
ALTER TABLE coupons ADD COLUMN user_id CHAR(36) NULL;
