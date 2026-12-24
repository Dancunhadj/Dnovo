import type { Database, Queryable } from "./database.mjs";
import { buildSku, type SkuPiece } from "../domain/sku";

/** Mesmo SQL da migração 023 (Postgres), embutido porque o servidor pode não conseguir ler os arquivos .sql. */
const SKU_COUNTERS_SQL = `CREATE TABLE IF NOT EXISTS sku_counters (
 period text PRIMARY KEY,
 last integer NOT NULL CHECK(last>0)
);
ALTER TABLE sku_counters ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON sku_counters FROM anon; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON sku_counters FROM authenticated; END IF;
END $$;
`;

/** Gera o próximo código do mês. O contador recomeça a cada mês; se o código já existir (mesmo mês de outro ano), usa o número seguinte. */
export async function nextSku(tx: Queryable, piece: SkuPiece, publishedAt: Date | string = new Date()) {
  const [{ period }] = (await tx.query<{ period: string }>("SELECT to_char($1::timestamptz AT TIME ZONE 'America/Sao_Paulo','YYYY-MM') period", [new Date(publishedAt).toISOString()])).rows;
  for (;;) {
    const [{ last }] = (await tx.query<{ last: number }>("INSERT INTO sku_counters(period,last) VALUES($1,1) ON CONFLICT(period) DO UPDATE SET last=sku_counters.last+1 RETURNING last", [period])).rows;
    const sku = buildSku(piece, Number(period.slice(5)), last);
    if (!(await tx.query("SELECT 1 FROM products WHERE sku=$1", [sku])).rows.length) return sku;
  }
}

/** Troca os códigos longos antigos (DN-...) pelo formato novo, por ordem de publicação. O antigo fica na auditoria. Idempotente. */
export async function shortenSkus(db: Database) {
  if (process.env.MYSQL_HOST || process.env.MYSQL_URL) return;
  try {
    const found = await db.query("SELECT 1 FROM information_schema.tables WHERE table_schema=current_schema() AND table_name='sku_counters'");
    if (!found.rows.length) await db.transaction(async (tx) => {
      for (const statement of SKU_COUNTERS_SQL.split(/;\n(?=ALTER|DO)/)) await tx.query(statement);
    });
    await db.transaction(async (tx) => {
      const old = (await tx.query<SkuPiece & { id: string; sku: string; published_at: Date }>(
        "SELECT id,sku,category,item,gender,age_group,size,published_at FROM products WHERE NOT demo AND sku LIKE 'DN-%' ORDER BY published_at,id FOR UPDATE")).rows;
      for (const piece of old) {
        const sku = await nextSku(tx, piece, piece.published_at);
        await tx.query("UPDATE products SET sku=$1 WHERE id=$2", [sku, piece.id]);
        await tx.query("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES(NULL,'product',$1,'sku_changed',$2)", [piece.id, JSON.stringify({ from: piece.sku, to: sku })]);
      }
    });
  } catch (error) {
    console.error("[dnovo:db] Não foi possível encurtar os códigos das peças.", error);
  }
}
