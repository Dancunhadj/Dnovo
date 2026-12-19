ALTER TABLE products ADD COLUMN IF NOT EXISTS gender text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS age_group text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS item text NOT NULL DEFAULT '';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS gender text NOT NULL DEFAULT '';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS age_group text NOT NULL DEFAULT '';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS item text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS products_catalog_fields ON products(status,category,item,gender,age_group);
