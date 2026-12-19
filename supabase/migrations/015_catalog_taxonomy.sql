CREATE TABLE IF NOT EXISTS catalog_categories (
  name text PRIMARY KEY CHECK (length(name) BETWEEN 1 AND 60),
  position integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS catalog_items (
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 60),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (category, name)
);
ALTER TABLE catalog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON catalog_categories, catalog_items FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON catalog_categories, catalog_items FROM authenticated; END IF;
END $$;
