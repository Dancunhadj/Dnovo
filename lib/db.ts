import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openDatabase, setup, type Database, type Queryable } from "./database.mjs";

const cache = globalThis as typeof globalThis & { dnovoDatabase?: Promise<Database> };
export function database() {
  cache.dnovoDatabase ??= (async () => {
    const db = await openDatabase();
    if (!process.env.DATABASE_URL && !process.env.MYSQL_HOST && !process.env.MYSQL_URL) await setup(db);
    else await ensureCatalogColumns(db);
    return db;
  })().catch((error) => {
    delete cache.dnovoDatabase;
    throw error;
  });
  return cache.dnovoDatabase;
}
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
    } else {
      await run(await readFile(resolve("supabase/migrations/012_catalog_fields.sql"), "utf8"));
      await run(await readFile(resolve("supabase/migrations/013_customer_profile.sql"), "utf8"));
      await run(await readFile(resolve("supabase/migrations/014_commission_notices.sql"), "utf8"));
    }
  } catch (error) {
    console.error("[dnovo:db] Não foi possível garantir as colunas do catálogo.", error);
  }
}
export async function rows<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await (executor ?? await database()).query<T>(sql, params)).rows;
}
export async function one<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await rows<T>(sql, params, executor))[0];
}
export { type Queryable };
