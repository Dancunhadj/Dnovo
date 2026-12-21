-- Cupom vale para as peças, para o frete ou para os dois.
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'pieces';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_discount integer NOT NULL DEFAULT 0;
