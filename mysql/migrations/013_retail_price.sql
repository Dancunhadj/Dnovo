-- Preço de referência no varejo (peça nova), em centavos. Opcional, informado pela equipe.
ALTER TABLE products ADD COLUMN retail_price BIGINT NULL;
