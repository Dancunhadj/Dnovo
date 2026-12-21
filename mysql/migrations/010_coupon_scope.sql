-- Cupom vale para as peças, para o frete ou para os dois.
ALTER TABLE coupons ADD COLUMN scope VARCHAR(10) NOT NULL DEFAULT 'pieces';
ALTER TABLE orders ADD COLUMN shipping_discount BIGINT NOT NULL DEFAULT 0;
