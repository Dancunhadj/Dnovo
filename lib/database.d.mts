export interface Queryable {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Database extends Queryable {
  transaction<T>(run: (transaction: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export function openDatabase(): Promise<Database>;
export function setup(database: Database): Promise<void>;
export function databaseErrorCode(error: unknown): string;
