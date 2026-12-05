CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL, name text NOT NULL,
 password text NOT NULL, role text NOT NULL DEFAULT 'cliente' CHECK(role IN ('cliente','avaliador','estoque','comercial','financeiro','atendimento','admin','superadmin')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (key text PRIMARY KEY, count integer NOT NULL, until timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL);
INSERT INTO settings VALUES ('commercial','{"proposalDays":7,"reserveMinutes":15,"commissionBps":4000,"bonusBps":2000,"promoLimitBps":3000,"releaseDays":7,"ownCurve":[0,500,1000,1500,2000,3000],"consignedCurve":[0,500,1000,1500,2000,2500]}'),('brand','{"name":"D Novo","slogan":"O extraordinário merece uma nova história.","inboundAddress":""}') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users, name text NOT NULL, category text NOT NULL, brand text NOT NULL,
 size text NOT NULL, color text NOT NULL, material text NOT NULL, condition text NOT NULL, description text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','PROPOSAL_SENT','PROPOSAL_ACCEPTED','IN_TRANSIT','RECEIVED','REVISION_REQUIRED','REVISION_SENT','CONFIRMED','RETURN_PENDING','RETURNED','BLOCKED','PUBLISHED')),
 tracking text, received_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid NOT NULL REFERENCES submissions, mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')), data bytea NOT NULL, position integer NOT NULL
);
CREATE TABLE IF NOT EXISTS proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid NOT NULL REFERENCES submissions, version integer NOT NULL, author_id uuid NOT NULL REFERENCES users, resale integer NOT NULL CHECK(resale>0), floor integer NOT NULL CHECK(floor>0 AND floor<=resale),
 direct integer NOT NULL CHECK(direct>0 AND direct<=resale), commission_bps integer NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000),
 bonus_bps integer NOT NULL CHECK(bonus_bps BETWEEN 0 AND 10000), curve jsonb NOT NULL, terms_version text NOT NULL, note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, UNIQUE(submission_id,version)
);
CREATE TABLE IF NOT EXISTS acceptances (
 proposal_id uuid PRIMARY KEY REFERENCES proposals, owner_id uuid NOT NULL REFERENCES users,
 option text NOT NULL CHECK(option IN ('direct_cash','direct_credit','consign_cash','consign_credit','declined')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inspections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid NOT NULL REFERENCES submissions, operator_id uuid NOT NULL REFERENCES users,
 result text NOT NULL CHECK(result IN ('approved','divergence','blocked')), notes text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS agreements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid UNIQUE NOT NULL REFERENCES submissions,
 proposal_id uuid UNIQUE NOT NULL REFERENCES acceptances, option text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, sku text UNIQUE NOT NULL, submission_id uuid UNIQUE REFERENCES submissions,
 agreement_id uuid UNIQUE REFERENCES agreements, owner_id uuid REFERENCES users, name text NOT NULL, brand text NOT NULL, category text NOT NULL, size text NOT NULL, color text NOT NULL DEFAULT '', material text NOT NULL DEFAULT '', condition text NOT NULL,
 description text NOT NULL, image text, initial_price integer NOT NULL CHECK(initial_price>0), price integer NOT NULL CHECK(price>0), floor integer NOT NULL CHECK(floor>0 AND price>=floor),
 cost integer NOT NULL DEFAULT 0 CHECK(cost>=0), mode text NOT NULL CHECK(mode IN ('own','consigned')), commission_bps integer NOT NULL DEFAULT 4000 CHECK(commission_bps BETWEEN 0 AND 10000),
 curve jsonb NOT NULL, status text NOT NULL CHECK(status IN ('available','reserved','sold','withdrawn')), published_at timestamptz NOT NULL DEFAULT now(), featured boolean NOT NULL DEFAULT false, demo boolean NOT NULL DEFAULT false,
 CHECK(demo OR (submission_id IS NOT NULL AND agreement_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS price_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products, prior integer NOT NULL, price integer NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS favorites (user_id uuid REFERENCES users, product_id uuid REFERENCES products, PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS cart (user_id uuid REFERENCES users, product_id uuid REFERENCES products, PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users, status text NOT NULL CHECK(status IN ('pending','paid','shipped','delivered','cancelled')),
 subtotal integer NOT NULL CHECK(subtotal>0), shipping integer NOT NULL CHECK(shipping>=0), external_amount integer NOT NULL CHECK(external_amount>=0), address jsonb NOT NULL,
 expires_at timestamptz NOT NULL, delivered_at timestamptz, tracking text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS order_items (
 order_id uuid REFERENCES orders, product_id uuid REFERENCES products, price integer NOT NULL CHECK(price>0), mode text NOT NULL, commission_bps integer NOT NULL, owner_id uuid REFERENCES users, agreement_id uuid REFERENCES agreements,
 PRIMARY KEY(order_id,product_id)
);
CREATE TABLE IF NOT EXISTS reservations (
 order_id uuid REFERENCES orders, product_id uuid REFERENCES products, active boolean NOT NULL DEFAULT true, PRIMARY KEY(order_id,product_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS reservation_one_per_piece ON reservations(product_id) WHERE active;
CREATE TABLE IF NOT EXISTS payment_events (id text PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS payouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL, product_id uuid NOT NULL, owner_id uuid NOT NULL REFERENCES users, amount integer NOT NULL CHECK(amount>0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','available','blocked','reversed')), UNIQUE(order_id,product_id), FOREIGN KEY(order_id,product_id) REFERENCES order_items
);
CREATE TABLE IF NOT EXISTS ledger (
 id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users, origin text NOT NULL, destination text NOT NULL, amount integer NOT NULL CHECK(amount>0), reference text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK(origin<>destination)
);
CREATE TABLE IF NOT EXISTS order_credits (
 order_id uuid REFERENCES orders, account text CHECK(account IN ('financial','principal','promo')), amount integer NOT NULL CHECK(amount>0), PRIMARY KEY(order_id,account)
);
CREATE TABLE IF NOT EXISTS audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES users, entity text NOT NULL, entity_id uuid NOT NULL, action text NOT NULL, detail jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS newsletter (email text PRIMARY KEY, consented_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS submissions_owner ON submissions(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS products_catalog ON products(status,category,published_at DESC);
CREATE INDEX IF NOT EXISTS orders_customer ON orders(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ledger_owner ON ledger(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS audit_entity ON audit(entity_id,created_at);
CREATE OR REPLACE FUNCTION immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Registro imutável'; END; $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['proposals','acceptances','agreements','inspections','ledger','audit','price_history','payment_events','order_items'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'immutable_'||t AND tgrelid=t::regclass) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION immutable_record()', 'immutable_'||t,t);
  END IF;
 END LOOP;
 FOREACH t IN ARRAY ARRAY['users','sessions','attempts','settings','submissions','photos','proposals','acceptances','inspections','agreements','products','price_history','favorites','cart','orders','order_items','reservations','payment_events','payouts','ledger','order_credits','audit','newsletter'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon',t); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE format('REVOKE ALL ON %I FROM authenticated',t); END IF;
 END LOOP;
END $$;
