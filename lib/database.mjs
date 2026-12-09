import { readFile, mkdir, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import mysql from "mysql2/promise";
import { seed } from "./seed.mjs";

function isMysqlConfigured() {
  return Boolean(process.env.MYSQL_URL || process.env.MYSQL_HOST);
}

/**
 * Translates PostgreSQL-style $1, $2 positional placeholders to MySQL `?`
 * and expands the params array accordingly.
 */
function toMysqlQuery(sql, params = []) {
  const expanded = [];
  const translated = sql.replace(/\$(\d+)/g, (_, idx) => {
    const pos = Number(idx) - 1;
    expanded.push(params[pos] === undefined ? null : params[pos]);
    return "?";
  });
  return { sql: translated, params: expanded };
}

function wrapMysqlExecutor(connOrPool) {
  return {
    async query(sql, params = []) {
      const { sql: mysqlSql, params: mysqlParams } = toMysqlQuery(sql, params);
      const [result] = await connOrPool.query(mysqlSql, mysqlParams);
      if (Array.isArray(result)) {
        return { rows: result, rowCount: result.length };
      }
      return { rows: [], rowCount: result?.affectedRows ?? 0 };
    },
    async exec(sql) {
      await connOrPool.query(sql);
    },
  };
}

export async function openDatabase() {
  if (isMysqlConfigured()) {
    const pool = process.env.MYSQL_URL
      ? mysql.createPool({ uri: process.env.MYSQL_URL, connectionLimit: 5, multipleStatements: true })
      : mysql.createPool({
          host: process.env.MYSQL_HOST,
          port: Number(process.env.MYSQL_PORT || 3306),
          user: process.env.MYSQL_USER,
          password: process.env.MYSQL_PASSWORD,
          database: process.env.MYSQL_DATABASE,
          connectionLimit: 5,
          connectTimeout: 5000,
          multipleStatements: true,
        });
    const base = wrapMysqlExecutor(pool);
    return {
      ...base,
      close: () => pool.end(),
      async transaction(run) {
        const conn = await pool.getConnection();
        const tx = wrapMysqlExecutor(conn);
        try {
          await conn.beginTransaction();
          const result = await run(tx);
          await conn.commit();
          return result;
        } catch (error) {
          await conn.rollback();
          throw error;
        } finally {
          conn.release();
        }
      },
    };
  }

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
    throw Object.assign(new Error("Configure MYSQL_HOST ou DATABASE_URL para acessar o banco."), { code: "DATABASE_URL_MISSING" });
  }
  const { PGlite } = await import("@electric-sql/pglite");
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
    "ER_ACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR", "ER_NO_SUCH_TABLE", "ER_DUP_ENTRY",
    "ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN", "ERR_TLS_CERT_ALTNAME_INVALID",
  ]);
  return allowed.has(code) ? code : "UNKNOWN";
}

export async function setup(db) {
  if (process.env.DNOVO_DEMO === "1" && (process.env.DATABASE_URL || isMysqlConfigured())) {
    throw new Error("Seed demonstrativo disponível apenas no banco local.");
  }
  const isMysql = isMysqlConfigured();
  const directory = resolve(isMysql ? "mysql/migrations" : "supabase/migrations");
  const migrations = (await readdir(directory)).filter(name => /^\d+_[\w]+\.sql$/.test(name)).sort();
  await db.transaction(async tx => {
    if (isMysql) {
      await tx.query("CREATE TABLE IF NOT EXISTS dnovo_migrations (name VARCHAR(255) PRIMARY KEY, applied_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    } else {
      if (process.env.DATABASE_URL) await tx.query("SELECT pg_advisory_xact_lock(430187201)");
      await tx.query("CREATE TABLE IF NOT EXISTS dnovo_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
      await tx.query("ALTER TABLE dnovo_migrations ENABLE ROW LEVEL SECURITY");
    }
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
