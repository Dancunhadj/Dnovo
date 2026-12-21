-- Cupons de desconto (criados por Admin/Super Admin, aplicados pela cliente no checkout).
CREATE TABLE IF NOT EXISTS coupons (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  code VARCHAR(40) NOT NULL,
  kind VARCHAR(10) NOT NULL,
  value BIGINT NOT NULL,
  min_amount BIGINT NOT NULL DEFAULT 0,
  max_uses INT NULL,
  expires_at DATETIME(6) NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by CHAR(36) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_coupon_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE orders ADD COLUMN coupon_id CHAR(36) NULL;
ALTER TABLE orders ADD COLUMN coupon_code VARCHAR(40) NULL;
ALTER TABLE orders ADD COLUMN discount BIGINT NOT NULL DEFAULT 0;
