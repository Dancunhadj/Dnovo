-- Cupons de desconto (criados por Admin/Super Admin, aplicados pela cliente no checkout).
CREATE TABLE IF NOT EXISTS coupons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 kind text NOT NULL CHECK(kind IN ('percent','fixed')),
 value integer NOT NULL CHECK(value>0),
 min_amount integer NOT NULL DEFAULT 0 CHECK(min_amount>=0),
 max_uses integer CHECK(max_uses IS NULL OR max_uses>0),
 expires_at timestamptz,
 active boolean NOT NULL DEFAULT true,
 created_by uuid REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES coupons;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS orders_coupon_idx ON orders(coupon_id);
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON coupons FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON coupons FROM authenticated; END IF;
END $$;
