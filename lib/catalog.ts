import { assertPermission, type User } from "./auth";
import { database, one, rows } from "./db";
import { audit } from "./workflow";
import { catalogItems as defaultItems, categories as defaultCategories } from "../domain/rules";

/** Categorias e itens (subcategorias) do catálogo, editáveis em /admin/categorias. */
export type Catalog = { categories: string[]; items: Record<string, string[]> };

const isMysql = () => Boolean(process.env.MYSQL_URL || process.env.MYSQL_HOST);
const PG_TABLES = `CREATE TABLE IF NOT EXISTS catalog_categories (
  name text PRIMARY KEY CHECK (length(name) BETWEEN 1 AND 60),
  position integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS catalog_items (
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 60),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (category, name)
);
ALTER TABLE catalog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON catalog_categories, catalog_items FROM anon; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON catalog_categories, catalog_items FROM authenticated; END IF;
END $$;`;

const MYSQL_TABLES = `CREATE TABLE IF NOT EXISTS catalog_categories (
  name VARCHAR(60) PRIMARY KEY,
  position INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS catalog_items (
  category VARCHAR(60) NOT NULL,
  name VARCHAR(100) NOT NULL,
  position INT NOT NULL DEFAULT 0,
  PRIMARY KEY (category, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const tableCache = globalThis as typeof globalThis & { dnovoCatalogTable?: Promise<void> };

function defaults(): Catalog {
  return { categories: [...defaultCategories], items: Object.fromEntries(defaultCategories.map((c) => [c, [...defaultItems[c]]])) };
}

/** Cria as tabelas (mesmo SQL da migração 015 / MySQL 006, embutido: o servidor de produção não lê arquivos do repositório) e grava a lista padrão na primeira vez. */
export function ensureCatalogTable() {
  tableCache.dnovoCatalogTable ??= (async () => {
    const db = (await database()) as Awaited<ReturnType<typeof database>> & { exec?: (sql: string) => Promise<unknown> };
    const sql = isMysql() ? MYSQL_TABLES : PG_TABLES;
    if (typeof db.exec === "function") await db.exec(sql);
    else await db.query(sql);
    const found = await one<{ n: number }>("SELECT COUNT(*) n FROM catalog_categories");
    if (Number(found?.n ?? 0) > 0) return;
    const base = defaults();
    await db.transaction(async (tx) => {
      for (const [i, c] of base.categories.entries()) {
        await tx.query("INSERT INTO catalog_categories(name,position) VALUES($1,$2)", [c, i]);
        for (const [j, item] of base.items[c].entries()) await tx.query("INSERT INTO catalog_items(category,name,position) VALUES($1,$2,$3)", [c, item, j]);
      }
    });
  })().catch((error) => {
    delete tableCache.dnovoCatalogTable;
    throw error;
  });
  return tableCache.dnovoCatalogTable;
}

export async function getCatalog(): Promise<Catalog> {
  try {
    await ensureCatalogTable();
    const [cats, items] = await Promise.all([
      rows<{ name: string }>("SELECT name FROM catalog_categories ORDER BY position, name"),
      rows<{ category: string; name: string }>("SELECT category,name FROM catalog_items ORDER BY position, name"),
    ]);
    if (!cats.length) return defaults();
    const catalog: Catalog = { categories: cats.map((c) => c.name), items: Object.fromEntries(cats.map((c) => [c.name, [] as string[]])) };
    for (const i of items) catalog.items[i.category]?.push(i.name);
    return catalog;
  } catch (error) {
    // Sem a tabela, usa a lista padrão: nunca derrubar a vitrine por isso.
    console.error("[dnovo:catalog]", (error as { code?: string })?.code ?? "UNKNOWN");
    return defaults();
  }
}

export async function isCatalogPair(category: string, item: string) {
  const catalog = await getCatalog();
  return catalog.items[category]?.includes(item) ?? false;
}

export async function isCatalogCategory(category: string) {
  return (await getCatalog()).categories.includes(category);
}

function clean(value: unknown, max: number, label: string) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 1 || text.length > max) throw new Error(`Informe ${label} com até ${max} caracteres.`);
  return text;
}

async function usage(column: "category" | "item", value: string, category?: string) {
  const where = column === "category" ? "category=$1" : "category=$2 AND item=$1";
  const params = column === "category" ? [value] : [value, category];
  const [p, s] = await Promise.all([
    one<{ n: number }>(`SELECT COUNT(*) n FROM products WHERE ${where}`, params),
    one<{ n: number }>(`SELECT COUNT(*) n FROM submissions WHERE ${where}`, params),
  ]);
  return Number(p?.n ?? 0) + Number(s?.n ?? 0);
}

export async function addCategory(actor: User, raw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const name = clean(raw, 60, "o nome da categoria");
  const catalog = await getCatalog();
  if (catalog.categories.some((c) => c.toLowerCase() === name.toLowerCase())) throw new Error(`A categoria ${name} já existe.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("INSERT INTO catalog_categories(name,position) VALUES($1,$2)", [name, catalog.categories.length]);
    await tx.query("INSERT INTO catalog_items(category,name,position) VALUES($1,'Outros',0)", [name]);
    await audit(tx, actor.id, "catalog", "", "category_added", { name });
  });
  return name;
}

export async function renameCategory(actor: User, fromRaw: unknown, toRaw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const from = clean(fromRaw, 60, "a categoria");
  const to = clean(toRaw, 60, "o novo nome da categoria");
  const catalog = await getCatalog();
  if (!catalog.categories.includes(from)) throw new Error("Categoria não encontrada.");
  if (from === to) return to;
  if (catalog.categories.some((c) => c !== from && c.toLowerCase() === to.toLowerCase())) throw new Error(`A categoria ${to} já existe.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("UPDATE catalog_categories SET name=$1 WHERE name=$2", [to, from]);
    await tx.query("UPDATE catalog_items SET category=$1 WHERE category=$2", [to, from]);
    await tx.query("UPDATE products SET category=$1 WHERE category=$2", [to, from]);
    await tx.query("UPDATE submissions SET category=$1 WHERE category=$2", [to, from]);
    await audit(tx, actor.id, "catalog", "", "category_renamed", { from, to });
  });
  return to;
}

export async function removeCategory(actor: User, raw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const name = clean(raw, 60, "a categoria");
  const catalog = await getCatalog();
  if (!catalog.categories.includes(name)) throw new Error("Categoria não encontrada.");
  if (catalog.categories.length <= 1) throw new Error("O catálogo precisa de pelo menos uma categoria.");
  const used = await usage("category", name);
  if (used) throw new Error(`${name} tem ${used} peça(s). Mova as peças para outra categoria antes de excluir.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("DELETE FROM catalog_items WHERE category=$1", [name]);
    await tx.query("DELETE FROM catalog_categories WHERE name=$1", [name]);
    await audit(tx, actor.id, "catalog", "", "category_removed", { name });
  });
  return name;
}

export async function addItem(actor: User, categoryRaw: unknown, raw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const category = clean(categoryRaw, 60, "a categoria");
  const name = clean(raw, 100, "o nome da subcategoria");
  const catalog = await getCatalog();
  const list = catalog.items[category];
  if (!list) throw new Error("Categoria não encontrada.");
  if (list.some((i) => i.toLowerCase() === name.toLowerCase())) throw new Error(`${name} já existe em ${category}.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("INSERT INTO catalog_items(category,name,position) VALUES($1,$2,$3)", [category, name, list.length]);
    await audit(tx, actor.id, "catalog", "", "item_added", { category, name });
  });
  return name;
}

export async function renameItem(actor: User, categoryRaw: unknown, fromRaw: unknown, toRaw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const category = clean(categoryRaw, 60, "a categoria");
  const from = clean(fromRaw, 100, "a subcategoria");
  const to = clean(toRaw, 100, "o novo nome da subcategoria");
  const list = (await getCatalog()).items[category];
  if (!list?.includes(from)) throw new Error("Subcategoria não encontrada.");
  if (from === to) return to;
  if (list.some((i) => i !== from && i.toLowerCase() === to.toLowerCase())) throw new Error(`${to} já existe em ${category}.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("UPDATE catalog_items SET name=$1 WHERE category=$2 AND name=$3", [to, category, from]);
    await tx.query("UPDATE products SET item=$1 WHERE category=$2 AND item=$3", [to, category, from]);
    await tx.query("UPDATE submissions SET item=$1 WHERE category=$2 AND item=$3", [to, category, from]);
    await audit(tx, actor.id, "catalog", "", "item_renamed", { category, from, to });
  });
  return to;
}

export async function removeItem(actor: User, categoryRaw: unknown, raw: unknown) {
  assertPermission(actor, "catalog");
  await ensureCatalogTable();
  const category = clean(categoryRaw, 60, "a categoria");
  const name = clean(raw, 100, "a subcategoria");
  const list = (await getCatalog()).items[category];
  if (!list?.includes(name)) throw new Error("Subcategoria não encontrada.");
  if (list.length <= 1) throw new Error("A categoria precisa de pelo menos uma subcategoria.");
  const used = await usage("item", name, category);
  if (used) throw new Error(`${name} tem ${used} peça(s). Mova as peças para outra subcategoria antes de excluir.`);
  await (await database()).transaction(async (tx) => {
    await tx.query("DELETE FROM catalog_items WHERE category=$1 AND name=$2", [category, name]);
    await audit(tx, actor.id, "catalog", "", "item_removed", { category, name });
  });
  return name;
}
