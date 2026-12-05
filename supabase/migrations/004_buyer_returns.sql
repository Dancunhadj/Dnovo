ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK(status IN ('pending','paid','shipped','delivered','cancelled','return_requested','refunded'));
CREATE TABLE buyer_returns (
  order_id uuid PRIMARY KEY REFERENCES orders,
  original_order_status text NOT NULL CHECK(original_order_status IN ('paid','shipped','delivered')),
  reason text NOT NULL CHECK(length(reason) BETWEEN 4 AND 1000),
  tracking text,
  inspection text,
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','in_transit','inspected','refunded')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refunds (
  order_id uuid PRIMARY KEY REFERENCES buyer_returns(order_id),
  external_amount integer NOT NULL CHECK(external_amount>=0),
  provider text NOT NULL CHECK(provider='sandbox'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER immutable_refunds BEFORE UPDATE OR DELETE ON refunds FOR EACH ROW EXECUTE FUNCTION immutable_record();
ALTER TABLE buyer_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['buyer_returns','refunds'] LOOP
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon',t); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON %I FROM authenticated',t); END IF;
 END LOOP;
END $$;
