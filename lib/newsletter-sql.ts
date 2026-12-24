/** Mesmo SQL das migrações 025 (Postgres) / 014 (MySQL): código de descadastro de cada inscrição. */
export const NEWSLETTER_TOKEN_SQL = "ALTER TABLE newsletter ADD COLUMN IF NOT EXISTS token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid();";
export const NEWSLETTER_TOKEN_MYSQL = `ALTER TABLE newsletter ADD COLUMN token CHAR(36) NULL UNIQUE;
UPDATE newsletter SET token=UUID() WHERE token IS NULL;`;
