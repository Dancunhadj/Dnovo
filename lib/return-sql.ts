/** Mesmo SQL da migração 024, embutido porque o servidor pode não conseguir ler os arquivos .sql. */
export const RETURN_REQUESTS_SQL = `ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'regret' CHECK(kind IN ('cancel','regret','defect','credit'));
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS items jsonb;
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS credit_amount integer CHECK(credit_amount IS NULL OR credit_amount>0);
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS posting_code text;
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS superfrete_id text;
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS label_status text CHECK(label_status IS NULL OR label_status IN ('issuing','issued'));
ALTER TABLE buyer_returns ADD COLUMN IF NOT EXISTS label_at timestamptz;
ALTER TABLE buyer_returns DROP CONSTRAINT IF EXISTS buyer_returns_status_check;
ALTER TABLE buyer_returns ADD CONSTRAINT buyer_returns_status_check CHECK(status IN ('requested','in_transit','inspected','refunded','credited','refused'));
`;
