/** Mesmo SQL das migrações 021 (Postgres) / 012 (MySQL), embutido porque o servidor pode não conseguir ler os arquivos .sql. */
export const INBOUND_LABELS_SQL = `CREATE TABLE IF NOT EXISTS inbound_labels (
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
`;
export const INBOUND_LABELS_MYSQL = `CREATE TABLE IF NOT EXISTS inbound_labels (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()), owner_id CHAR(36) NOT NULL, pieces JSON NOT NULL,
  service VARCHAR(20) NOT NULL, service_name VARCHAR(100) NOT NULL, company VARCHAR(100) NOT NULL, price BIGINT NOT NULL, sender JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', expires_at DATETIME(6) NOT NULL, checkout_url TEXT NULL, payment_id VARCHAR(100) NULL,
  superfrete_id VARCHAR(100) NULL, tracking VARCHAR(70) NULL, issuing_at DATETIME(6) NULL, error TEXT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE KEY uq_inbound_label_payment (payment_id), INDEX inbound_labels_owner (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;
