-- Etiquetas de envio pagas por quem vende (SuperFrete).
CREATE TABLE IF NOT EXISTS inbound_labels (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()), owner_id CHAR(36) NOT NULL, pieces JSON NOT NULL,
  service VARCHAR(20) NOT NULL, service_name VARCHAR(100) NOT NULL, company VARCHAR(100) NOT NULL, price BIGINT NOT NULL, sender JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', expires_at DATETIME(6) NOT NULL, checkout_url TEXT NULL, payment_id VARCHAR(100) NULL,
  superfrete_id VARCHAR(100) NULL, tracking VARCHAR(70) NULL, issuing_at DATETIME(6) NULL, error TEXT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE KEY uq_inbound_label_payment (payment_id), INDEX inbound_labels_owner (owner_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
