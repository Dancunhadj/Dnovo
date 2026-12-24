-- Preço de referência no varejo (peça nova), em centavos. Opcional, informado pela equipe.
ALTER TABLE products ADD COLUMN IF NOT EXISTS retail_price integer CHECK(retail_price IS NULL OR retail_price>0);
