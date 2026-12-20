-- Reserva de carrinho: a peça fica indisponível para outras clientes por 10 minutos após entrar num carrinho.
-- Itens que já estavam em carrinhos não ganham reserva (data antiga).
ALTER TABLE cart ADD COLUMN IF NOT EXISTS added_at timestamptz NOT NULL DEFAULT '1970-01-01T00:00:00Z';
ALTER TABLE cart ALTER COLUMN added_at SET DEFAULT now();
CREATE INDEX IF NOT EXISTS cart_product_added_idx ON cart(product_id, added_at);
