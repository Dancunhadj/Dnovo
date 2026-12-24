-- Numeração das peças por mês (AAAA-MM, horário de São Paulo), usada no código da peça.
CREATE TABLE IF NOT EXISTS sku_counters (
 period text PRIMARY KEY,
 last integer NOT NULL CHECK(last>0)
);
ALTER TABLE sku_counters ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON sku_counters FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON sku_counters FROM authenticated; END IF;
END $$;
