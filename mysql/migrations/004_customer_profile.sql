ALTER TABLE users
  ADD COLUMN profile JSON NULL,
  ADD COLUMN marketing_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN marketing_opt_in_at DATETIME(6) NULL;
