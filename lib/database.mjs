import { readFile, mkdir, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { seed } from "./seed.mjs";

export async function openDatabase() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000 });
    return {
      query: (sql, params) => pool.query(sql, params),
      exec: (sql) => pool.query(sql),
      close: () => pool.end(),
      async transaction(run) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await run(client);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === "production" && process.env.DNOVO_LOCAL_DB !== "1") {
    throw Object.assign(new Error("Configure DATABASE_URL para acessar o PostgreSQL."), { code: "DATABASE_URL_MISSING" });
  }
  const directory = resolve(/*turbopackIgnore: true*/ process.env.DNOVO_DATA_DIR || ".data/postgres");
  await mkdir(directory, { recursive: true });
  const db = new PGlite(directory);
  await db.waitReady;
  return db;
}
export function databaseErrorCode(error) {
  const code = error?.code;
  const allowed = new Set([
    "DATABASE_URL_MISSING", "28P01", "28000", "3D000", "42P01", "42501", "53300",
    "ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN", "ERR_TLS_CERT_ALTNAME_INVALID",
  ]);
  return allowed.has(code) ? code : "UNKNOWN";
}

export async function setup(db) {
  if (process.env.DNOVO_DEMO === "1" && process.env.DATABASE_URL) {
    throw new Error("Seed demonstrativo disponível apenas no banco local.");
  }
  const directory = resolve("supabase/migrations");
  const migrations = (await readdir(directory)).filter(name => /^\d+_[\w]+\.sql$/.test(name)).sort();
  await db.transaction(async tx => {
    if (process.env.DATABASE_URL) await tx.query("SELECT pg_advisory_xact_lock(430187201)");
    await tx.query("CREATE TABLE IF NOT EXISTS dnovo_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    await tx.query("ALTER TABLE dnovo_migrations ENABLE ROW LEVEL SECURITY");
    for (const name of migrations) {
      const applied = await tx.query("SELECT name FROM dnovo_migrations WHERE name=$1", [name]);
      if (applied.rows.length) continue;
      const sql = await readFile(resolve(directory, name), "utf8");
      if (typeof tx.exec === "function") await tx.exec(sql);
      else await tx.query(sql);
      await tx.query("INSERT INTO dnovo_migrations(name) VALUES($1)", [name]);
    }
    if (process.env.DNOVO_DEMO === "1") await seed(tx);
  });
}
