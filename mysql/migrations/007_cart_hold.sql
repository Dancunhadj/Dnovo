-- Reserva de carrinho: a peça fica indisponível para outras clientes por 10 minutos após entrar num carrinho.
ALTER TABLE cart ADD COLUMN added_at DATETIME(6) NOT NULL DEFAULT '1970-01-01 00:00:00';
ALTER TABLE cart ALTER COLUMN added_at SET DEFAULT (CURRENT_TIMESTAMP(6));
CREATE INDEX cart_product_added_idx ON cart(product_id, added_at);
