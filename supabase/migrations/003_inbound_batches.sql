CREATE TABLE inbound_shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users,
  tracking text NOT NULL CHECK(length(tracking) BETWEEN 4 AND 70),
  carrier text NOT NULL CHECK(length(carrier) <= 100),
  dispatched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id, tracking)
);
ALTER TABLE submissions ADD COLUMN inbound_id uuid REFERENCES inbound_shipments;
ALTER TABLE inbound_shipments ENABLE ROW LEVEL SECURITY;
CREATE INDEX submissions_inbound ON submissions(inbound_id) WHERE inbound_id IS NOT NULL;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON inbound_shipments FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON inbound_shipments FROM authenticated; END IF;
END $$;
