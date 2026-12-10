ALTER TABLE inspections DROP CONSTRAINT IF EXISTS inspections_result_check;
ALTER TABLE inspections ADD CONSTRAINT inspections_result_check CHECK (result IN ('approved','divergence','rejected','blocked'));
ALTER TABLE inspections ADD COLUMN IF NOT EXISTS suggested_resale integer CHECK (suggested_resale IS NULL OR suggested_resale > 0);
ALTER TABLE photos ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'submission' CHECK (stage IN ('submission','inspection'));
