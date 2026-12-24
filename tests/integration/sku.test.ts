import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { User } from "../../lib/auth";
import { buildSku } from "../../domain/sku";
import { database, one, rows } from "../../lib/db";
import { nextSku, shortenSkus } from "../../lib/sku";
import { createPiece } from "../../lib/workflow";

let directory: string;
let admin: User;
const dress = { category: "Roupas", item: "Vestidos", gender: "Feminino", age_group: "Adulto", size: "M" };
const fields = { ...dress, name: "Vestido", brand: "Marca", color: "Preto", material: "Seda", condition: "Excelente", description: "Vestido teste", details: {} };
const create = (extra = {}) => createPiece(admin, { ...fields, ...extra }, [{ mime: "image/png", data: Buffer.from([0]) }], { price: 50000, cost: 0 });
const skuOf = async (submission: string) => (await one<{ sku: string }>("SELECT sku FROM products WHERE submission_id=$1", [submission])).sku;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-sku-"));
  process.env.DNOVO_DATA_DIR = directory;
  process.env.DNOVO_DEMO = "0";
  admin = await one<User>("INSERT INTO users(email,name,password,role) VALUES('admin@example.test','Teste','hash','admin') RETURNING id,email,name,role");
});
afterAll(async () => {
  if (!directory) return;
  await (await database()).close();
  await rm(directory, { recursive: true, force: true });
});

it("monta o código com iniciais, tamanho, mês e número", () => {
  expect(buildSku(dress, 12, 1)).toBe("DNRVFAM1201");
  expect(buildSku({ category: "Acessórios", item: "Óculos de sol", gender: "Unissex", age_group: "Adulto", size: "Único" }, 1, 12)).toBe("DNAOUAU0112");
  expect(buildSku({ category: "Calçados", item: "", gender: null, age_group: "Infantil", size: "37" }, 3, 100)).toBe("DNCXXI3703100");
});

it("numera no mês (horário de São Paulo), recomeça no mês seguinte e nunca repete em outro ano", async () => {
  const db = await database();
  expect(await nextSku(db, dress, "2030-02-01T02:59:00Z")).toBe("DNRVFAM0101");
  expect(await nextSku(db, dress, "2030-02-01T03:00:00Z")).toBe("DNRVFAM0201");
  expect(await nextSku(db, { ...dress, size: "G" }, "2030-02-02T12:00:00Z")).toBe("DNRVFAG0202");
  const id = await create();
  await rows("UPDATE products SET sku='DNRVFAM0301' WHERE submission_id=$1", [id]);
  expect(await nextSku(db, dress, "2031-03-10T12:00:00Z")).toBe("DNRVFAM0302");
});

it("encurta os códigos antigos por ordem de publicação, guarda o anterior e não muda na segunda vez", async () => {
  const [second, first] = [await create(), await create({ size: "P" })];
  await rows("UPDATE products SET sku='DN-ANTIGO-2',published_at='2029-05-02T12:00:00Z' WHERE submission_id=$1", [second]);
  await rows("UPDATE products SET sku='DN-ANTIGO-1',published_at='2029-05-01T12:00:00Z' WHERE submission_id=$1", [first]);
  const db = await database();
  await rows("DROP TABLE sku_counters");
  await shortenSkus(db);
  await shortenSkus(db);
  expect([await skuOf(first), await skuOf(second)]).toEqual(["DNRVFAP0501", "DNRVFAM0502"]);
  expect(await rows("SELECT detail FROM audit WHERE action='sku_changed' ORDER BY detail->>'to' DESC")).toEqual([
    { detail: { from: "DN-ANTIGO-1", to: "DNRVFAP0501" } }, { detail: { from: "DN-ANTIGO-2", to: "DNRVFAM0502" } }]);
  expect((await one<{ slug: string }>("SELECT slug FROM products WHERE submission_id=$1", [first])).slug).toBe(first);
});
