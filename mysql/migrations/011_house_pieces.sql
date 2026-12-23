-- Peças do próprio brechó: cadastradas pela equipe, sem contrato de consignação e sem comissão.
ALTER TABLE submissions ADD COLUMN house BOOLEAN NOT NULL DEFAULT FALSE;
