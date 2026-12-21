-- Promoção de frete grátis por peça (marcada por Admin/Super Admin).
ALTER TABLE products ADD COLUMN IF NOT EXISTS free_shipping boolean NOT NULL DEFAULT false;
