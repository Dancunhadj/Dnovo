ALTER TABLE newsletter ADD COLUMN token CHAR(36) NULL UNIQUE;
UPDATE newsletter SET token=UUID() WHERE token IS NULL;
