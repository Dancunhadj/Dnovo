import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { User } from "../../lib/auth";
import { database, one } from "../../lib/db";
import { deleteProduct, reprice, updateProduct, type ProductEdit } from "../../lib/shop";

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
  await expect(deleteProduct(superadmin, await product("del-2", "own", 5, "sold"))).rejects.toThrow("vendida");
});
