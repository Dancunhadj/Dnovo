ALTER TABLE products
  ADD COLUMN gender VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN age_group VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN item VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE submissions
  ADD COLUMN gender VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN age_group VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN item VARCHAR(100) NOT NULL DEFAULT '';
CREATE INDEX products_catalog_fields ON products(status,category,item,gender,age_group);
