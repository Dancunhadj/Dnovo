import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { User } from "../../lib/auth";
import { database, one, rows } from "../../lib/db";
import { HOUSE_PIECES_SQL } from "../../lib/house-sql";
import { createPiece, type PieceFields } from "../../lib/workflow";
import { confirmPayment, deleteProduct, OWNER_STATUS_SQL, PRODUCT_STATUS_SQL, STAFF_STATUS_SQL, reprice, reserve, updateProduct, type ProductEdit } from "../../lib/shop";

let directory: string;
let superadmin: User;
let admin: User;
let realAdmin: User;
const curve = JSON.stringify([0, 500, 1000, 1500, 2000, 2500]);

async function product(slug: string, mode: "own" | "consigned", days: number, status = "available") {
  return (await one<{ id: string }>(
    `INSERT INTO products(slug,sku,name,brand,category,size,color,material,condition,description,initial_price,price,floor,mode,curve,status,published_at,demo)
     VALUES($1,$1,'Blazer','Marca','Roupas','M','Preto','Lã','Excelente','Blazer teste',50000,47500,40000,$2,$3,$4,now()-make_interval(days=>$5),true) RETURNING id`,
    [slug, mode, curve, status, days],
  )).id;
}
const edit = (price: number): ProductEdit => ({
  name: "Blazer editado", brand: "Outra", category: "Roupas", item: "Blazers e alfaiataria", gender: "Masculino", age_group: "Infantil", size: "G", color: "Azul", material: "Linho",
  condition: "Muito bom", description: "Nova descrição", price, featured: true,
});

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-products-"));
  process.env.DNOVO_DATA_DIR = directory;
  process.env.DNOVO_DEMO = "0";
  process.env.DNOVO_PAYMENT_SANDBOX = "1";
  const create = (email: string, role: User["role"]) => one<User>(
    "INSERT INTO users(email,name,password,role) VALUES($1,'Teste','hash',$2) RETURNING id,email,name,role", [email, role]);
  superadmin = await create("super@example.test", "superadmin");
  admin = await create("comercial@example.test", "comercial");
  realAdmin = await create("admin@example.test", "admin");
});
afterAll(async () => {
  if (!directory) return;
  await (await database()).close();
  await rm(directory, { recursive: true, force: true });
});

it("só admin e Super Admin editam, e o preço manual sobrevive à reprecificação", async () => {
  const id = await product("own-1", "own", 45);
  await expect(updateProduct(admin, id, edit(30000))).rejects.toThrow("permissão");
  await updateProduct(superadmin, id, edit(30000));
  const saved = await one("SELECT name,brand,item,gender,age_group,price,floor,featured FROM products WHERE id=$1", [id]);
  expect(saved).toEqual({ name: "Blazer editado", brand: "Outra", item: "Blazers e alfaiataria", gender: "Masculino", age_group: "Infantil", price: 30000, floor: 30000, featured: true });
  await reprice(null);
  expect((await one<{ price: number }>("SELECT price FROM products WHERE id=$1", [id])).price).toBe(30000);
  expect(await one("SELECT prior,price,reason FROM price_history WHERE product_id=$1", [id])).toEqual({ prior: 47500, price: 30000, reason: "manual" });
  await updateProduct(superadmin, id, edit(90000));
  await reprice(null);
  expect((await one<{ price: number }>("SELECT price FROM products WHERE id=$1", [id])).price).toBe(90000);
});

it("valor no varejo: exige ser maior que o preço, sobrevive a edições sem o campo e pode ser apagado", async () => {
  const id = await product("retail-1", "own", 5);
  const retail = async () => (await one<{ retail_price: number | null }>("SELECT retail_price FROM products WHERE id=$1", [id])).retail_price;
  await expect(updateProduct(superadmin, id, { ...edit(30000), retail_price: 30000 })).rejects.toThrow("varejo");
  await updateProduct(superadmin, id, { ...edit(30000), retail_price: 90000 });
  await updateProduct(superadmin, id, edit(30000));
  expect(await retail()).toBe(90000);
  await updateProduct(superadmin, id, { ...edit(30000), retail_price: null });
  expect(await retail()).toBeNull();
});

it("respeita o mínimo do contrato na consignação e bloqueia preço de peça vendida", async () => {
  const consigned = await product("cons-1", "consigned", 10);
  await expect(updateProduct(realAdmin, consigned, edit(30000))).rejects.toThrow("mínimo do contrato");
  await updateProduct(realAdmin, consigned, edit(42000));
  await updateProduct(superadmin, consigned, edit(30000));
  expect(await one("SELECT price,floor FROM products WHERE id=$1", [consigned])).toEqual({ price: 30000, floor: 30000 });
  const sold = await product("sold-1", "own", 10, "sold");
  await expect(updateProduct(superadmin, sold, edit(30000))).rejects.toThrow("disponível");
  await updateProduct(superadmin, sold, edit(47500));
  expect((await one<{ name: string }>("SELECT name FROM products WHERE id=$1", [sold])).name).toBe("Blazer editado");
});

it("exclui a peça do site, mas não peça vendida", async () => {
  const id = await product("del-1", "own", 5);
  const buyer = await one<User>("INSERT INTO users(email,name,password,role) VALUES('buyer@example.test','B','hash','cliente') RETURNING id,email,name,role");
  await one("INSERT INTO cart VALUES($1,$2) RETURNING user_id", [buyer.id, id]);
  await expect(deleteProduct(admin, id)).rejects.toThrow("permissão");
  await deleteProduct(realAdmin, id);
  expect(await one("SELECT status FROM products WHERE id=$1", [id])).toEqual({ status: "withdrawn" });
  expect(await one("SELECT count(*)::int n FROM cart WHERE product_id=$1", [id])).toEqual({ n: 0 });
  const shown = (pid: string) => one(`SELECT ${PRODUCT_STATUS_SQL} status FROM products p WHERE p.id=$1`, [pid]);
  expect(await shown(id)).toEqual({ status: "deleted" });
  // Devolução/reembolso também tira da loja, mas continua "Retirada".
  expect(await shown(await product("ret-1", "own", 5, "withdrawn"))).toEqual({ status: "withdrawn" });
  await expect(deleteProduct(superadmin, await product("del-2", "own", 5, "sold"))).rejects.toThrow("vendida");
});

const fields: PieceFields = {
  name: "Bolsa do brechó", brand: "Marca", category: "Bolsas", item: "Bolsas de ombro", gender: "Feminino", age_group: "Adulto", size: "Único", color: "Preta",
  material: "Couro", condition: "Excelente", description: "Bolsa comprada pelo brechó", details: {},
};
const photo = [{ mime: "image/webp", data: Buffer.from("foto") }];

it("peça do brechó: só a equipe cadastra, vai direto para a loja e a venda não gera comissão nem repasse", async () => {
  const client = await one<User>("INSERT INTO users(email,name,password,role) VALUES('client-house@example.test','C','hash','cliente') RETURNING id,email,name,role");
  await expect(createPiece(client, fields, photo, { price: 50000, cost: 0 })).rejects.toThrow("permissão");
  await expect(createPiece(admin, fields, photo, { price: 0, cost: 0 })).rejects.toThrow("preço");
  const id = await createPiece(admin, fields, photo, { price: 50000, cost: 40000 });
  expect(await one("SELECT mode,commission_bps,owner_id,agreement_id,price,floor,cost,status FROM products WHERE submission_id=$1", [id]))
    .toEqual({ mode: "own", commission_bps: 0, owner_id: null, agreement_id: null, price: 50000, floor: 40000, cost: 40000, status: "available" });
  const { id: productId } = await one<{ id: string }>("UPDATE products SET free_shipping=true WHERE submission_id=$1 RETURNING id", [id]);
  await rows("INSERT INTO cart(user_id,product_id) VALUES($1,$2)", [client.id, productId]);
  const order = await reserve(client, { postal: "01310100" }, false);
  await confirmPayment(order, "house-event", 50000, client.id);
  expect(await one("SELECT status FROM products WHERE id=$1", [productId])).toEqual({ status: "sold" });
  expect(await one("SELECT count(*)::int n FROM commission_notices WHERE reference LIKE $1", [order + "%"])).toEqual({ n: 0 });
  expect(await one("SELECT count(*)::int n FROM payouts WHERE order_id=$1", [order])).toEqual({ n: 0 });
});

it("o banco continua recusando peça de cliente publicada sem contrato", async () => {
  const id = await createPiece(admin, fields, photo);
  expect(await one("SELECT status,house FROM submissions WHERE id=$1", [id])).toEqual({ status: "SUBMITTED", house: false });
  await rows("UPDATE submissions SET received_at=now(),status='PUBLISHED' WHERE id=$1", [id]);
  const insert = (owner: string | null) => rows(`INSERT INTO products(slug,sku,submission_id,owner_id,name,brand,category,size,condition,description,image,initial_price,price,floor,mode,commission_bps,curve,status)
    SELECT 'x','x',$1,$2,'x','x','x','x','x','x','/api/fotos/'||f.id::text,100,100,100,'own',0,'[]','available' FROM photos f WHERE f.submission_id=$1`, [id, owner]);
  await expect(insert(null)).rejects.toThrow("peça do brechó");
});

it("o SQL embutido é igual ao da migração", async () => {
  expect(HOUSE_PIECES_SQL).toBe(await readFile("supabase/migrations/020_house_pieces.sql", "utf8"));
});

it("peça cadastrada mostra Excluída para a dona e a equipe só quando o anúncio foi excluído", async () => {
  const shown = (sql: string, sid: string) => one(`SELECT ${sql} status FROM submissions s WHERE s.id=$1`, [sid]);
  const sid = await createPiece(realAdmin, fields, photo, { price: 50000, cost: 0 });
  for (const sql of [OWNER_STATUS_SQL, STAFF_STATUS_SQL]) expect(await shown(sql, sid)).toEqual({ status: "PUBLISHED" });
  await deleteProduct(realAdmin, (await one<{ id: string }>("SELECT id FROM products WHERE submission_id=$1", [sid])).id);
  for (const sql of [OWNER_STATUS_SQL, STAFF_STATUS_SQL]) expect(await shown(sql, sid)).toEqual({ status: "deleted" });
});
