import { loadEnvFile } from "node:process";
import { databaseErrorCode, openDatabase, setup } from "../lib/database.mjs";

let db;
try {
  for (const file of [".env.local", ".env"]) {
    try { loadEnvFile(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }

  if (process.argv.includes("--remote")) {
    if (!process.env.DATABASE_URL?.trim() && !process.env.MYSQL_HOST?.trim() && !process.env.MYSQL_URL?.trim()) {
      throw Object.assign(new Error("DATABASE_URL ou MYSQL_HOST ausente."), { code: "DATABASE_URL_MISSING" });
    }
    process.env.DNOVO_DEMO = "0";
  }

  db = await openDatabase();
  await setup(db);
  console.log("Banco preparado.");
} catch (error) {
  console.error("[dnovo:db:setup] Falha ao preparar o banco.", { code: databaseErrorCode(error) });
  process.exitCode = 1;
} finally {
  await db?.close();
}
