ALTER TABLE newsletter ADD COLUMN IF NOT EXISTS token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid();
