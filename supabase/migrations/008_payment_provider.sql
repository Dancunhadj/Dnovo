ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_provider text CHECK (payment_provider IS NULL OR payment_provider IN ('mercadopago','sandbox','credits'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_preference_id text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_checkout_url text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_payment_id text;
ALTER TABLE refunds DROP CONSTRAINT IF EXISTS refunds_provider_check;
ALTER TABLE refunds ADD CONSTRAINT refunds_provider_check CHECK (provider IN ('sandbox','mercadopago','credits'));
