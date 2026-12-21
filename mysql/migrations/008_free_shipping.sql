-- Promoção de frete grátis por peça (marcada por Admin/Super Admin).
ALTER TABLE products ADD COLUMN free_shipping BOOLEAN NOT NULL DEFAULT FALSE;
