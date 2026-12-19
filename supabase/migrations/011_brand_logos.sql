CREATE TABLE IF NOT EXISTS brand_logos (
  brand text PRIMARY KEY CHECK (length(brand) BETWEEN 1 AND 200),
  data bytea NOT NULL,
  mime text NOT NULL,
  source text NOT NULL DEFAULT 'upload' CHECK (source IN ('upload', 'suggestion')),
  updated_by uuid REFERENCES users ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE brand_logos ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON brand_logos FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON brand_logos FROM authenticated; END IF;
END $$;
