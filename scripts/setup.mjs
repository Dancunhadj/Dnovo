import { loadEnvFile } from "node:process";
import { openDatabase, setup } from "../lib/database.mjs";
try { loadEnvFile(".env.local"); } catch (error) { if (error.code !== "ENOENT") throw error; }
const db = await openDatabase();
try { await setup(db); console.log("Banco preparado."); } finally { await db.close(); }
