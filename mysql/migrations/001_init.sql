-- D Novo MySQL 8.0+ Schema
-- Monetary values stored in integer cents (BIGINT).

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  roles JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(128) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  token VARCHAR(128) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  used_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_password_resets_user (user_id, created_at),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attempts (
  `key` VARCHAR(255) PRIMARY KEY,
  count INT NOT NULL,
  until DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  `key` VARCHAR(128) PRIMARY KEY,
  value JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id CHAR(36) PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  batch_id CHAR(36) NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL,
  brand VARCHAR(120) NOT NULL,
  size VARCHAR(60) NOT NULL,
  color VARCHAR(60) NOT NULL,
  material VARCHAR(120) NOT NULL,
  declared_condition VARCHAR(80) NOT NULL,
  defects TEXT NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(64) NOT NULL,
  tracking_code VARCHAR(120) NULL,
  received_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_submissions_owner FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS photos (
  id CHAR(36) PRIMARY KEY,
  submission_id CHAR(36) NOT NULL,
  product_id CHAR(36) NULL,
  kind VARCHAR(40) NOT NULL,
  stage VARCHAR(32) NOT NULL DEFAULT 'submission',
  mime VARCHAR(80) NOT NULL,
  data LONGBLOB NOT NULL,
  public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_photos_submission FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proposals (
  id CHAR(36) PRIMARY KEY,
  submission_id CHAR(36) NOT NULL,
  version INT NOT NULL,
  author_id CHAR(36) NOT NULL,
  resale_cents BIGINT NOT NULL,
  direct_cash_cents BIGINT NOT NULL,
  direct_credit_cents BIGINT NOT NULL,
  commission_bps INT NOT NULL,
  bonus_bps INT NOT NULL,
  min_price_cents BIGINT NOT NULL,
  curve JSON NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  status VARCHAR(64) NOT NULL,
  notes TEXT NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_proposals_sub_ver (submission_id, version),
  CONSTRAINT fk_proposals_submission FOREIGN KEY (submission_id) REFERENCES submissions(id),
  CONSTRAINT fk_proposals_author FOREIGN KEY (author_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acceptances (
  id CHAR(36) PRIMARY KEY,
  proposal_id CHAR(36) NOT NULL UNIQUE,
  owner_id CHAR(36) NOT NULL,
  modality VARCHAR(40) NOT NULL,
  terms_version VARCHAR(40) NOT NULL,
  accepted_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_acceptances_proposal FOREIGN KEY (proposal_id) REFERENCES proposals(id),
  CONSTRAINT fk_acceptances_owner FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inspections (
  id CHAR(36) PRIMARY KEY,
  submission_id CHAR(36) NOT NULL,
  inspector_id CHAR(36) NOT NULL,
  approved BOOLEAN NOT NULL,
  grade VARCHAR(80) NOT NULL,
  divergence TEXT NULL,
  suggested_resale BIGINT NULL,
  checklist JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_inspections_submission FOREIGN KEY (submission_id) REFERENCES submissions(id),
  CONSTRAINT fk_inspections_inspector FOREIGN KEY (inspector_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS agreements (
  id CHAR(36) PRIMARY KEY,
  submission_id CHAR(36) NOT NULL UNIQUE,
  owner_id CHAR(36) NOT NULL,
  proposal_id CHAR(36) NOT NULL,
  modality VARCHAR(40) NOT NULL,
  commission_bps INT NOT NULL,
  min_price_cents BIGINT NOT NULL,
  curve JSON NOT NULL,
  terms_version VARCHAR(40) NOT NULL,
  status VARCHAR(40) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_agreements_submission FOREIGN KEY (submission_id) REFERENCES submissions(id),
  CONSTRAINT fk_agreements_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT fk_agreements_proposal FOREIGN KEY (proposal_id) REFERENCES proposals(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cashback_promotions (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  min_amount_cents BIGINT NOT NULL,
  cashback_bps INT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_cashback_promotions_active (active, created_at),
  CONSTRAINT fk_cashback_promotions_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id CHAR(36) PRIMARY KEY,
  sku VARCHAR(64) NOT NULL UNIQUE,
  slug VARCHAR(255) NOT NULL UNIQUE,
  submission_id CHAR(36) NULL UNIQUE,
  owner_id CHAR(36) NULL,
  modality VARCHAR(40) NOT NULL,
  title VARCHAR(255) NOT NULL,
  brand VARCHAR(120) NOT NULL,
  category VARCHAR(100) NOT NULL,
  size VARCHAR(60) NOT NULL,
  measurements VARCHAR(255) NOT NULL DEFAULT '',
  color VARCHAR(60) NOT NULL,
  material VARCHAR(120) NOT NULL,
  `condition` VARCHAR(80) NOT NULL,
  defects TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  acquisition_cost_cents BIGINT NOT NULL DEFAULT 0,
  initial_price_cents BIGINT NOT NULL,
  current_price_cents BIGINT NOT NULL,
  min_price_cents BIGINT NOT NULL,
  commission_bps INT NOT NULL DEFAULT 4000,
  curve JSON NOT NULL,
  location VARCHAR(80) NOT NULL DEFAULT 'E01-S01-P01',
  status VARCHAR(40) NOT NULL,
  cashback_promotion_id CHAR(36) NULL,
  published_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_products_submission FOREIGN KEY (submission_id) REFERENCES submissions(id),
  CONSTRAINT fk_products_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT fk_products_cashback FOREIGN KEY (cashback_promotion_id) REFERENCES cashback_promotions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS price_history (
  id CHAR(36) PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  previous_cents BIGINT NOT NULL,
  next_cents BIGINT NOT NULL,
  reason VARCHAR(255) NOT NULL,
  discount_bps INT NOT NULL,
  changed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_price_history_product FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorites (
  user_id CHAR(36) NOT NULL,
  product_id CHAR(36) NOT NULL,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart (
  user_id CHAR(36) NOT NULL,
  product_id CHAR(36) NOT NULL,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id CHAR(36) PRIMARY KEY,
  buyer_id CHAR(36) NOT NULL,
  status VARCHAR(40) NOT NULL,
  subtotal_cents BIGINT NOT NULL,
  shipping_cents BIGINT NOT NULL,
  credit_used_cents BIGINT NOT NULL DEFAULT 0,
  bonus_used_cents BIGINT NOT NULL DEFAULT 0,
  financial_used_cents BIGINT NOT NULL DEFAULT 0,
  payable_cents BIGINT NOT NULL,
  cashback_amount_cents BIGINT NOT NULL DEFAULT 0,
  payment_method VARCHAR(40) NOT NULL,
  payment_provider VARCHAR(32) NULL,
  provider_preference_id VARCHAR(128) NULL,
  provider_checkout_url TEXT NULL,
  provider_payment_id VARCHAR(128) NULL,
  address JSON NOT NULL,
  tracking_code VARCHAR(120) NULL,
  delivered_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_orders_buyer FOREIGN KEY (buyer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id CHAR(36) PRIMARY KEY,
  order_id CHAR(36) NOT NULL,
  product_id CHAR(36) NOT NULL UNIQUE,
  price_cents BIGINT NOT NULL,
  modality VARCHAR(40) NOT NULL,
  commission_bps INT NOT NULL,
  owner_id CHAR(36) NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_order_items_owner FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reservations (
  id CHAR(36) PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  buyer_id CHAR(36) NOT NULL,
  order_id CHAR(36) NULL,
  status VARCHAR(40) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_reservations_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_reservations_buyer FOREIGN KEY (buyer_id) REFERENCES users(id),
  CONSTRAINT fk_reservations_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_events (
  id VARCHAR(128) PRIMARY KEY,
  order_id CHAR(36) NOT NULL,
  received_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_payment_events_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payouts (
  id CHAR(36) PRIMARY KEY,
  order_item_id CHAR(36) NOT NULL UNIQUE,
  owner_id CHAR(36) NOT NULL,
  amount_cents BIGINT NOT NULL,
  status VARCHAR(40) NOT NULL,
  released_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_payouts_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id),
  CONSTRAINT fk_payouts_owner FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  bucket VARCHAR(40) NOT NULL,
  delta_cents BIGINT NOT NULL,
  reference VARCHAR(128) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_ledger_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_credits (
  order_id CHAR(36) PRIMARY KEY,
  buyer_id CHAR(36) NOT NULL,
  financial_cents BIGINT NOT NULL DEFAULT 0,
  principal_cents BIGINT NOT NULL DEFAULT 0,
  bonus_cents BIGINT NOT NULL DEFAULT 0,
  status VARCHAR(40) NOT NULL,
  CONSTRAINT fk_order_credits_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_order_credits_buyer FOREIGN KEY (buyer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NULL,
  action VARCHAR(120) NOT NULL,
  entity VARCHAR(80) NOT NULL,
  entity_id VARCHAR(128) NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter (
  email VARCHAR(255) PRIMARY KEY,
  consented_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inbound_shipments (
  id CHAR(36) PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  carrier VARCHAR(120) NOT NULL,
  tracking_code VARCHAR(120) NOT NULL,
  status VARCHAR(40) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  received_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_inbound_shipments_owner FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS buyer_returns (
  id CHAR(36) PRIMARY KEY,
  order_id CHAR(36) NOT NULL UNIQUE,
  buyer_id CHAR(36) NOT NULL,
  reason TEXT NOT NULL,
  tracking_code VARCHAR(120) NULL,
  status VARCHAR(40) NOT NULL,
  inspected_by CHAR(36) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_buyer_returns_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_buyer_returns_buyer FOREIGN KEY (buyer_id) REFERENCES users(id),
  CONSTRAINT fk_buyer_returns_inspector FOREIGN KEY (inspected_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id CHAR(36) PRIMARY KEY,
  order_id CHAR(36) NOT NULL UNIQUE,
  return_id CHAR(36) NOT NULL UNIQUE,
  buyer_id CHAR(36) NOT NULL,
  payable_cents BIGINT NOT NULL,
  financial_cents BIGINT NOT NULL,
  principal_cents BIGINT NOT NULL,
  bonus_cents BIGINT NOT NULL,
  status VARCHAR(40) NOT NULL,
  processed_by CHAR(36) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_refunds_return FOREIGN KEY (return_id) REFERENCES buyer_returns(id),
  CONSTRAINT fk_refunds_buyer FOREIGN KEY (buyer_id) REFERENCES users(id),
  CONSTRAINT fk_refunds_processor FOREIGN KEY (processed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS withdrawals (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  amount_cents BIGINT NOT NULL,
  pix_key VARCHAR(255) NOT NULL,
  status VARCHAR(40) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  reviewed_by CHAR(36) NULL,
  paid_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_withdrawals_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_withdrawals_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clearances (
  id CHAR(36) PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  suggested_price_cents BIGINT NOT NULL,
  previous_price_cents BIGINT NOT NULL,
  discount_bps INT NOT NULL,
  reason TEXT NOT NULL,
  requires_owner_auth BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(40) NOT NULL,
  suggested_by CHAR(36) NULL,
  approved_by CHAR(36) NULL,
  owner_authorized_at DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_clearances_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_clearances_suggester FOREIGN KEY (suggested_by) REFERENCES users(id),
  CONSTRAINT fk_clearances_approver FOREIGN KEY (approved_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_products_status_published ON products(status, published_at);
CREATE INDEX idx_ledger_user_bucket ON ledger(user_id, bucket);
CREATE INDEX idx_reservations_product_status ON reservations(product_id, status);
CREATE INDEX idx_submissions_owner ON submissions(owner_id, created_at);
