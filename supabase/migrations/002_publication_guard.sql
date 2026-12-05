CREATE FUNCTION verify_publication() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  eligible boolean;
BEGIN
  IF NEW.demo THEN RETURN NEW; END IF;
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
CREATE TRIGGER product_publication_guard BEFORE INSERT OR UPDATE OF submission_id,agreement_id,owner_id,image,demo ON products
FOR EACH ROW EXECUTE FUNCTION verify_publication();
