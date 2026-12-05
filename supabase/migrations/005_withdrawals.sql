CREATE TABLE withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES users,
  request_key uuid NOT NULL,
  amount integer NOT NULL CHECK (amount BETWEEN 100 AND 100000000),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','validating','approved','processing','paid','rejected','cancelled','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, request_key)
);
CREATE INDEX withdrawals_customer_date ON withdrawals(customer_id, created_at DESC);
CREATE INDEX withdrawals_status_date ON withdrawals(status, created_at DESC);
ALTER TABLE withdrawals ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON withdrawals FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON withdrawals FROM authenticated; END IF;
END $$;
