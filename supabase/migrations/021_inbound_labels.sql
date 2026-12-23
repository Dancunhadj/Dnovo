-- Etiquetas de envio pagas por quem vende (SuperFrete).
CREATE TABLE IF NOT EXISTS inbound_labels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users,
 pieces jsonb NOT NULL,
 service text NOT NULL,
 service_name text NOT NULL,
 company text NOT NULL,
 price integer NOT NULL CHECK(price>0),
 sender jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cancelled','paid','issuing','issued','dispatched','refund_due')),
 expires_at timestamptz NOT NULL,
 checkout_url text,
 payment_id text UNIQUE,
 superfrete_id text,
 tracking text,
 issuing_at timestamptz,
 error text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inbound_labels_owner ON inbound_labels(owner_id,created_at DESC);
ALTER TABLE inbound_labels ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON inbound_labels FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON inbound_labels FROM authenticated; END IF;
END $$;
