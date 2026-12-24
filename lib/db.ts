import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { HOUSE_PIECES_MYSQL, HOUSE_PIECES_SQL } from "./house-sql";
import { INBOUND_LABELS_MYSQL, INBOUND_LABELS_SQL } from "./inbound-label-sql";
import { NEWSLETTER_TOKEN_MYSQL, NEWSLETTER_TOKEN_SQL } from "./newsletter-sql";
import { RETURN_REQUESTS_SQL } from "./return-sql";
import { shortenSkus } from "./sku";
import { openDatabase, setup, type Database, type Queryable } from "./database.mjs";

const cache = globalThis as typeof globalThis & { dnovoDatabase?: Promise<Database> };
export function database() {
  cache.dnovoDatabase ??= (async () => {
    const db = await openDatabase();
    if (!process.env.DATABASE_URL && !process.env.MYSQL_HOST && !process.env.MYSQL_URL) await setup(db);
    else {
      await ensureCatalogColumns(db);
      await ensureHousePieces(db);
      await ensureInboundLabels(db);
      await ensureReturnRequests(db);
      await ensureNewsletterToken(db);
      if (process.env.DNOVO_DEMO !== "1") await removeDemoProducts(db);
    }
    await shortenSkus(db);
    return db;
  })().catch((error) => {
    delete cache.dnovoDatabase;
    throw error;
  });
  return cache.dnovoDatabase;
}
const CART_HOLD_SQL = `ALTER TABLE cart ADD COLUMN IF NOT EXISTS added_at timestamptz NOT NULL DEFAULT '1970-01-01T00:00:00Z';
ALTER TABLE cart ALTER COLUMN added_at SET DEFAULT now();
CREATE INDEX IF NOT EXISTS cart_product_added_idx ON cart(product_id, added_at);`;
const CART_HOLD_MYSQL = `ALTER TABLE cart ADD COLUMN added_at DATETIME(6) NOT NULL DEFAULT '1970-01-01 00:00:00';
ALTER TABLE cart ALTER COLUMN added_at SET DEFAULT (CURRENT_TIMESTAMP(6));
CREATE INDEX cart_product_added_idx ON cart(product_id, added_at);`;
/** Mesmo SQL das migrações 017 (Postgres) / 008 (MySQL): frete grátis por peça. */
const FREE_SHIPPING_SQL = "ALTER TABLE products ADD COLUMN IF NOT EXISTS free_shipping boolean NOT NULL DEFAULT false;";
const FREE_SHIPPING_MYSQL = "ALTER TABLE products ADD COLUMN free_shipping BOOLEAN NOT NULL DEFAULT FALSE;";
/** Mesmo SQL das migrações 022 (Postgres) / 013 (MySQL): preço de referência no varejo. */
const RETAIL_PRICE_SQL = "ALTER TABLE products ADD COLUMN IF NOT EXISTS retail_price integer CHECK(retail_price IS NULL OR retail_price>0);";
const RETAIL_PRICE_MYSQL = "ALTER TABLE products ADD COLUMN retail_price BIGINT NULL;";
/** Mesmo SQL da migração 018 (Postgres): cupons de desconto. */
const COUPONS_SQL = `CREATE TABLE IF NOT EXISTS coupons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 kind text NOT NULL CHECK(kind IN ('percent','fixed')),
 value integer NOT NULL CHECK(value>0),
 min_amount integer NOT NULL DEFAULT 0 CHECK(min_amount>=0),
 max_uses integer CHECK(max_uses IS NULL OR max_uses>0),
 expires_at timestamptz,
 active boolean NOT NULL DEFAULT true,
 created_by uuid REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES coupons;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS orders_coupon_idx ON orders(coupon_id);
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'pieces';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_discount integer NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users;`;
const COUPONS_MYSQL = `CREATE TABLE IF NOT EXISTS coupons (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()), code VARCHAR(40) NOT NULL, kind VARCHAR(10) NOT NULL, value BIGINT NOT NULL,
  min_amount BIGINT NOT NULL DEFAULT 0, max_uses INT NULL, expires_at DATETIME(6) NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by CHAR(36) NULL, created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), UNIQUE KEY uq_coupon_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE orders ADD COLUMN coupon_id CHAR(36) NULL;
ALTER TABLE orders ADD COLUMN coupon_code VARCHAR(40) NULL;
ALTER TABLE orders ADD COLUMN discount BIGINT NOT NULL DEFAULT 0;`;
/**
 * Garante as colunas de gênero, faixa e item e a ficha do cliente mesmo quando o deploy não rodou as migrações
 * e a tabela de notificações de comissão (mesmo SQL das migrações 012-014 / MySQL 003-005). Não bloqueia o site se falhar.
 */
async function ensureCatalogColumns(db: Database) {
  try {
    const run = (sql: string) => {
      const exec = (db as Database & { exec?: (sql: string) => Promise<unknown> }).exec;
      return typeof exec === "function" ? exec.call(db, sql) : db.query(sql);
    };
    if (process.env.MYSQL_HOST || process.env.MYSQL_URL) {
      const found = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='products' AND column_name='item'");
      if (Number(found.rows[0]?.n) === 0) await run(await readFile(resolve("mysql/migrations/003_catalog_fields.sql"), "utf8"));
      const profile = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='users' AND column_name='profile'");
      if (Number(profile.rows[0]?.n) === 0) await run(await readFile(resolve("mysql/migrations/004_customer_profile.sql"), "utf8"));
      await run(await readFile(resolve("mysql/migrations/005_commission_notices.sql"), "utf8"));
      const hold = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='cart' AND column_name='added_at'");
      if (Number(hold.rows[0]?.n) === 0) await run(CART_HOLD_MYSQL);
      const free = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='products' AND column_name='free_shipping'");
      if (Number(free.rows[0]?.n) === 0) await run(FREE_SHIPPING_MYSQL);
      const retail = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='products' AND column_name='retail_price'");
      if (Number(retail.rows[0]?.n) === 0) await run(RETAIL_PRICE_MYSQL);
      const coupons = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='orders' AND column_name='discount'");
      if (Number(coupons.rows[0]?.n) === 0) await run(COUPONS_MYSQL);
      const scope = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='coupons' AND column_name='scope'");
      if (Number(scope.rows[0]?.n) === 0) await run("ALTER TABLE coupons ADD COLUMN scope VARCHAR(10) NOT NULL DEFAULT 'pieces';\nALTER TABLE orders ADD COLUMN shipping_discount BIGINT NOT NULL DEFAULT 0;");
      const personal = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='coupons' AND column_name='user_id'");
      if (Number(personal.rows[0]?.n) === 0) await run("ALTER TABLE coupons ADD COLUMN user_id CHAR(36) NULL;");
    } else {
      // SQL embutido (não depende de ler arquivos no servidor). Mesmo conteúdo da migração 016.
      await run(CART_HOLD_SQL);
      await run(FREE_SHIPPING_SQL);
      await run(RETAIL_PRICE_SQL);
      await run(COUPONS_SQL);
      await run(await readFile(resolve("supabase/migrations/012_catalog_fields.sql"), "utf8"));
      await run(await readFile(resolve("supabase/migrations/013_customer_profile.sql"), "utf8"));
      await run(await readFile(resolve("supabase/migrations/014_commission_notices.sql"), "utf8"));
    }
  } catch (error) {
    console.error("[dnovo:db] Não foi possível garantir as colunas do catálogo.", error);
  }
}
/** Garante a origem "do brechó" nas peças. Só roda uma vez: a coluna é criada junto com as demais regras. */
async function ensureHousePieces(db: Database) {
  try {
    const isMysql = Boolean(process.env.MYSQL_HOST || process.env.MYSQL_URL);
    const found = await db.query<{ n: number }>(`SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=${isMysql ? "DATABASE()" : "current_schema()"} AND table_name='submissions' AND column_name='house'`);
    if (Number(found.rows[0]?.n) > 0) return;
    const sql = isMysql ? HOUSE_PIECES_MYSQL : HOUSE_PIECES_SQL;
    await db.transaction(async (tx) => { await tx.query(sql); });
  } catch (error) {
    console.error("[dnovo:db] Não foi possível preparar as peças do brechó.", error);
  }
}
/** Cria a tabela das etiquetas de quem vende quando o deploy não rodou as migrações. */
async function ensureInboundLabels(db: Database) {
  try {
    const isMysql = Boolean(process.env.MYSQL_HOST || process.env.MYSQL_URL);
    const found = await db.query<{ n: number }>(`SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema=${isMysql ? "DATABASE()" : "current_schema()"} AND table_name='inbound_labels'`);
    if (Number(found.rows[0]?.n) === 0) await db.query(isMysql ? INBOUND_LABELS_MYSQL : INBOUND_LABELS_SQL);
  } catch (error) {
    console.error("[dnovo:db] Não foi possível preparar as etiquetas de envio.", error);
  }
}
/** Código de descadastro da newsletter quando o deploy não rodou as migrações. */
async function ensureNewsletterToken(db: Database) {
  try {
    const isMysql = Boolean(process.env.MYSQL_HOST || process.env.MYSQL_URL);
    const found = await db.query<{ n: number }>(`SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=${isMysql ? "DATABASE()" : "current_schema()"} AND table_name='newsletter' AND column_name='token'`);
    if (Number(found.rows[0]?.n) === 0) await db.query(isMysql ? NEWSLETTER_TOKEN_MYSQL : NEWSLETTER_TOKEN_SQL);
  } catch (error) {
    console.error("[dnovo:db] Não foi possível preparar a newsletter.", error);
  }
}
/** Campos da solicitação de devolução (só Postgres: o esquema MySQL de devoluções nunca foi usado pelo site). */
async function ensureReturnRequests(db: Database) {
  if (process.env.MYSQL_HOST || process.env.MYSQL_URL) return;
  try {
    const found = await db.query<{ n: number }>("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='buyer_returns' AND column_name='label_at'");
    if (Number(found.rows[0]?.n) === 0) await db.transaction(async (tx) => { await tx.query(RETURN_REQUESTS_SQL); });
  } catch (error) {
    console.error("[dnovo:db] Não foi possível preparar as devoluções.", error);
  }
}
/**
 * Tira do banco real as peças de demonstração (marcas "Acervo 01/02/03", demo=true).
 * Peças presas a pedidos ou liquidações só saem da loja (status withdrawn); as demais são apagadas. Idempotente.
 */
async function removeDemoProducts(db: Database) {
  const fake = "(demo OR brand IN ('Acervo 01','Acervo 02','Acervo 03'))";
  const linked = "(EXISTS(SELECT 1 FROM order_items o WHERE o.product_id=products.id) OR EXISTS(SELECT 1 FROM clearances c WHERE c.product_id=products.id) OR EXISTS(SELECT 1 FROM reservations r WHERE r.product_id=products.id))";
  const step = async (label: string, sql: string, params: unknown[] = []) => {
    try { await db.query(sql, params); return true; }
    catch (error) { console.error(`[dnovo:db] Peças de demonstração: falhou ${label}.`, error); return false; }
  };
  // 1) Tira tudo da loja de uma vez (não depende de nenhuma outra tabela).
  await step("retirar da loja", `UPDATE products SET status=CASE WHEN status='sold' THEN status ELSE 'withdrawn' END, featured=false WHERE ${fake}`);
  await step("limpar carrinhos", `DELETE FROM cart WHERE product_id IN (SELECT id FROM products WHERE ${fake})`);
  await step("limpar favoritos", `DELETE FROM favorites WHERE product_id IN (SELECT id FROM products WHERE ${fake})`);
  // 2) Apaga, uma a uma, as que não têm pedido/liquidação. Falha em uma não desfaz as outras.
  let ids: { id: string }[] = [];
  try { ids = (await db.query<{ id: string }>(`SELECT id FROM products WHERE ${fake} AND NOT ${linked}`)).rows; }
  catch { ids = (await db.query<{ id: string }>(`SELECT id FROM products WHERE ${fake}`).catch(() => ({ rows: [] }))).rows; }
  let removed = 0;
  for (const { id } of ids) {
    try {
      await db.transaction(async (tx) => {
        await tx.query("DELETE FROM price_history WHERE product_id=$1", [id]);
        await tx.query("DELETE FROM products WHERE id=$1", [id]);
      });
      removed++;
    } catch { /* fica como withdrawn */ }
  }
  if (removed) console.info("[dnovo:db] Peças de demonstração apagadas:", removed);
}
export async function rows<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await (executor ?? await database()).query<T>(sql, params)).rows;
}
export async function one<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await rows<T>(sql, params, executor))[0];
}
export { type Queryable };
