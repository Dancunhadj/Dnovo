import { openDatabase, setup, type Database, type Queryable } from "./database.mjs";

const cache = globalThis as typeof globalThis & { dnovoDatabase?: Promise<Database> };
export function database() {
  cache.dnovoDatabase ??= (async () => {
    const db = await openDatabase();
    if (!process.env.DATABASE_URL && !process.env.MYSQL_HOST && !process.env.MYSQL_URL) await setup(db);
    return db;
  })().catch((error) => {
    delete cache.dnovoDatabase;
    throw error;
  });
  return cache.dnovoDatabase;
}
export async function rows<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await (executor ?? await database()).query<T>(sql, params)).rows;
}
export async function one<T>(sql: string, params: unknown[] = [], executor?: Queryable) {
  return (await rows<T>(sql, params, executor))[0];
}
export { type Queryable };
