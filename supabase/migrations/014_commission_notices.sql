CREATE TABLE IF NOT EXISTS commission_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('sale','negotiation')),
 reference text NOT NULL,
 title text NOT NULL,
 detail text NOT NULL DEFAULT '',
 base_amount integer NOT NULL DEFAULT 0 CHECK(base_amount>=0),
 commission integer NOT NULL DEFAULT 0 CHECK(commission>=0),
 payee_id uuid REFERENCES users,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid')),
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz,
 paid_by uuid REFERENCES users,
 UNIQUE(kind,reference)
);
CREATE INDEX IF NOT EXISTS commission_notices_status ON commission_notices(status,created_at DESC);
ALTER TABLE commission_notices ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON commission_notices FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON commission_notices FROM authenticated; END IF;
END $$;
