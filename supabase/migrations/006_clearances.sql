CREATE TABLE clearances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products,
  created_by uuid NOT NULL REFERENCES users,
  owner_id uuid REFERENCES users,
  owner_required boolean NOT NULL,
  prior_price integer NOT NULL CHECK (prior_price > 0),
  offered_price integer NOT NULL CHECK (offered_price > 0 AND offered_price < prior_price),
  prior_floor integer NOT NULL CHECK (prior_floor > 0 AND prior_floor <= prior_price),
  reason text NOT NULL CHECK (length(reason) BETWEEN 4 AND 500),
  status text NOT NULL CHECK (status IN ('waiting_owner','waiting_staff','applied','declined','cancelled')),
  owner_decided_at timestamptz,
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT owner_required OR owner_id IS NOT NULL),
  CHECK (NOT owner_required OR status NOT IN ('waiting_staff','applied') OR owner_decided_at IS NOT NULL)
);
CREATE UNIQUE INDEX clearance_one_pending ON clearances(product_id)
  WHERE status IN ('waiting_owner','waiting_staff');
CREATE INDEX clearances_owner_date ON clearances(owner_id,created_at DESC);
ALTER TABLE clearances ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON clearances FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON clearances FROM authenticated; END IF;
END $$;
UPDATE settings SET value='{"clearanceDays":90,"clearanceDiscountBps":1000}'::jsonb || value WHERE key='commercial';
