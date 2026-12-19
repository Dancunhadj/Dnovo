CREATE TABLE IF NOT EXISTS commission_notices (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  kind VARCHAR(20) NOT NULL,
  reference VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail TEXT NOT NULL,
  base_amount BIGINT NOT NULL DEFAULT 0,
  commission BIGINT NOT NULL DEFAULT 0,
  payee_id CHAR(36) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  paid_at DATETIME(6) NULL,
  paid_by CHAR(36) NULL,
  UNIQUE KEY uq_commission_notice (kind, reference),
  INDEX idx_commission_notices_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
