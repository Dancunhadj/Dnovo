/** Mesmo SQL da migração 020 (Postgres), embutido porque o servidor pode não conseguir ler os arquivos .sql. */
export const HOUSE_PIECES_SQL = String.raw`-- Peças do próprio brechó: cadastradas pela equipe, sem contrato de consignação e sem comissão.
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS house boolean NOT NULL DEFAULT false;
DO $$ DECLARE c text; BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='products'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%agreement_id%' LOOP
    EXECUTE format('ALTER TABLE products DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE products ADD CONSTRAINT products_origin_check CHECK(demo OR (submission_id IS NOT NULL AND (agreement_id IS NOT NULL OR (mode='own' AND commission_bps=0 AND owner_id IS NULL))));
CREATE OR REPLACE FUNCTION verify_publication() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  eligible boolean;
BEGIN
  IF NEW.demo THEN RETURN NEW; END IF;
  IF NEW.agreement_id IS NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM submissions s
      JOIN photos f ON f.submission_id=s.id AND NEW.image='/api/fotos/'||f.id::text
      WHERE s.id=NEW.submission_id AND s.house AND s.received_at IS NOT NULL AND s.status='PUBLISHED'
    ) INTO eligible;
    IF NOT eligible THEN RAISE EXCEPTION 'Publicação sem contrato exige peça do brechó com foto'; END IF;
    RETURN NEW;
  END IF;
  SELECT EXISTS (
    SELECT 1
    FROM submissions s
    JOIN agreements a ON a.submission_id=s.id AND a.id=NEW.agreement_id
    JOIN proposals p ON p.id=a.proposal_id AND p.submission_id=s.id
    JOIN acceptances ac ON ac.proposal_id=p.id AND ac.owner_id=s.owner_id AND ac.option=a.option
    JOIN LATERAL (
      SELECT result FROM inspections WHERE submission_id=s.id ORDER BY created_at DESC,id DESC LIMIT 1
    ) i ON i.result='approved' OR (i.result='divergence' AND p.version>1)
    JOIN photos f ON f.submission_id=s.id AND NEW.image='/api/fotos/'||f.id::text
    WHERE s.id=NEW.submission_id AND s.owner_id=NEW.owner_id AND s.received_at IS NOT NULL
      AND s.status IN ('CONFIRMED','PUBLISHED')
  ) INTO eligible;
  IF NOT eligible THEN RAISE EXCEPTION 'Publicação exige recebimento, análise física, contrato e foto aprovada'; END IF;
  RETURN NEW;
END;
$$;
`;
export const HOUSE_PIECES_MYSQL = "ALTER TABLE submissions ADD COLUMN house BOOLEAN NOT NULL DEFAULT FALSE;";
