CREATE TABLE IF NOT EXISTS cashback_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
  min_amount integer NOT NULL CHECK (min_amount > 0),
  cashback_bps integer NOT NULL CHECK (cashback_bps BETWEEN 1 AND 10000),
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cashback_promotions_active ON cashback_promotions(active, created_at DESC);
ALTER TABLE cashback_promotions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON cashback_promotions FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON cashback_promotions FROM authenticated; END IF;
END $$;

ALTER TABLE products ADD COLUMN IF NOT EXISTS cashback_promotion_id uuid REFERENCES cashback_promotions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS products_cashback_promo ON products(cashback_promotion_id) WHERE cashback_promotion_id IS NOT NULL;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS cashback_amount integer NOT NULL DEFAULT 0 CHECK (cashback_amount >= 0);

UPDATE settings
SET value = '{"floorBps":7000,"directBps":2500,"coinRateCents":100,"coinDiscountBps":1000}'::jsonb || value
WHERE key = 'commercial';
