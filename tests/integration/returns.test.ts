import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { User } from "../../lib/auth";
import { database, one, rows } from "../../lib/db";
import { RETURN_REQUESTS_SQL } from "../../lib/return-sql";
import { advanceReturn, issueReturnLabel, listPurchases, postReturn, type BuyerReturn } from "../../lib/returns";
import { balances, transfer } from "../../lib/workflow";

let directory: string;
let buyer: User; let other: User; let owner: User; let admin: User;
let balance = 500;
let bought: string[] = [];
const calls: { path: string; body: Record<string, unknown> | null }[] = [];
const count = (path: string) => calls.filter((c) => c.path === path).length;
const profile = JSON.stringify({ phone: "11987654321", postal: "30130010", street: "Rua da Bahia", number: "10", district: "Centro", city: "Belo Horizonte", state: "MG" });
const returned = async (id: string) => (await one<BuyerReturn>("SELECT * FROM buyer_returns WHERE order_id=$1", [id]))!;
const status = async (id: string) => (await one<{ status: string }>("SELECT status FROM orders WHERE id=$1", [id])).status;
const coins = async () => (await balances(buyer.id)).principal ?? 0;

/** Pedido entregue há `days` dias (pago no mesmo dia), com peças consignadas e repasse pendente. */
async function delivered(days: number, prices: number[], opts: { names?: string[]; promo?: number; discount?: number; payout?: string } = {}) {
  const subtotal = prices.reduce((a, b) => a + b, 0);
  const order = await one<{ id: string }>(`INSERT INTO orders(user_id,status,subtotal,discount,shipping,external_amount,address,expires_at,delivered_at,created_at,payment_provider)
    VALUES($1,'delivered',$2,$3,2500,$4,'{}',now(),now()-make_interval(days=>$5),now()-make_interval(days=>$5),'sandbox') RETURNING id`,
    [buyer.id, subtotal, opts.discount ?? 0, subtotal + 2500 - (opts.promo ?? 0) - (opts.discount ?? 0), days]);
  const items: string[] = [];
  for (const [i, price] of prices.entries()) {
    const { id } = await one<{ id: string }>(`INSERT INTO products(slug,sku,owner_id,name,brand,category,size,condition,description,initial_price,price,floor,mode,curve,status,demo)
      VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,$2,'Marca','Roupas','M','Excelente','Teste',$3,$3,$3,'consigned','[0,0,0,0,0,0]','sold',true) RETURNING id`, [owner.id, opts.names?.[i] ?? "Casaco " + i, price]);
    await rows("INSERT INTO order_items(order_id,product_id,price,mode,commission_bps,owner_id) VALUES($1,$2,$3,'consigned',4000,$4)", [order.id, id, price, owner.id]);
    const payout = opts.payout ?? "pending";
    await rows("INSERT INTO payouts(order_id,product_id,owner_id,amount,status) VALUES($1,$2,$3,$4,$5)", [order.id, id, owner.id, price * 0.6, payout]);
    await transfer(await database(), "payout:pending:" + id, owner.id, "company", payout === "available" ? "financial" : "pending", price * 0.6, order.id);
    items.push(id);
  }
  if (opts.promo) await rows("INSERT INTO order_credits VALUES($1,'promo',$2)", [order.id, opts.promo]);
  return { id: order.id, items };
}

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-returns-"));
  Object.assign(process.env, { DNOVO_DATA_DIR: directory, DNOVO_DEMO: "0", DNOVO_PAYMENT_SANDBOX: "1", SUPERFRETE_TOKEN: "teste", SUPERFRETE_CEP_ORIGEM: "01001000" });
  vi.stubGlobal("fetch", async (url: string, init: { body?: string }) => {
    const path = new URL(url).pathname.replace("/api/v0", "");
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    if (path === "/user") return Response.json({ firstname: "D", lastname: "Novo", phone: "11987654321", document: "52998224725", email: "a@b.c", balance });
    if (path === "/user/addresses") return Response.json({ data: [{ postal_code: "01001-000", address: "Praça da Sé", number: "1", district: "Sé", city: "São Paulo", state: "SP" }] });
    if (path === "/cart") return Response.json({ id: "SF" + calls.length });
    if (path === "/checkout") { bought.push(body.orders[0]); return Response.json({ success: true }); }
    if (path.startsWith("/order/info/")) { const id = path.split("/").pop()!; return Response.json({ status: bought.includes(id) ? "released" : "pending", tracking: "BR" + id }); }
    return Response.json([{ id: 31, name: "Loggi", price: 15, delivery_time: 5, company: { name: "loggi" } }, { id: 1, name: "PAC", price: 18, delivery_time: 5, company: { name: "Correios" } }]);
  });
  const create = (email: string, role: string) => one<User>("INSERT INTO users(email,name,password,role,profile) VALUES($1,'Ana Teste','hash',$2,$3) RETURNING id,email,name,role", [email, role, profile]);
  buyer = await create("buyer@example.test", "cliente");
  other = await create("other@example.test", "cliente");
  owner = await create("owner@example.test", "cliente");
  admin = await create("admin@example.test", "admin");
});
beforeEach(() => { balance = 500; bought = []; calls.length = 0; });
afterAll(async () => { await (await database()).close(); await rm(directory, { recursive: true, force: true }); });

it("troca uma peça do pedido por DNovoCoin, menos o envio, sem mexer na outra", async () => {
  const { id, items } = await delivered(10, [10000, 30000], { promo: 4000 });
  expect((await listPurchases(buyer.id)).find((o) => o.id === id)?.kinds).toEqual(["credit", "defect"]);
  await expect(advanceReturn(other, id, "request", "Não serviu", { kind: "credit", items })).rejects.toThrow("indisponível");
  await expect(advanceReturn(buyer, id, "request", "Não serviu", { kind: "credit" })).rejects.toThrow("Escolha as peças");
  await expect(advanceReturn(buyer, id, "request", "Mudei de ideia", { kind: "regret" })).rejects.toThrow("tipo de devolução");
  await advanceReturn(buyer, id, "request", "Não serviu", { kind: "credit", items: [items[0]] });
  expect(await returned(id)).toMatchObject({ kind: "credit", credit_amount: 6500, items: [items[0]] });
  await Promise.allSettled([issueReturnLabel(buyer, id), issueReturnLabel(buyer, id)]);
  expect([count("/cart"), count("/checkout")]).toEqual([1, 1]);
  expect(calls.find((c) => c.path === "/cart")!.body).toMatchObject({ service: 1, from: { postal_code: "30130010" }, to: { postal_code: "01001000" } });
  await postReturn(buyer, id);
  expect((await returned(id)).status).toBe("in_transit");
  await advanceReturn(admin, id, "inspect", "Sem uso e com etiqueta");
  const before = await balances(buyer.id);
  await Promise.all([advanceReturn(admin, id, "refund", ""), advanceReturn(admin, id, "refund", "")]);
  const after = await balances(buyer.id);
  // 25% dos R$ 40 de bônus voltam como bônus; o resto vira DNovoCoin.
  expect([(after.promo ?? 0) - (before.promo ?? 0), (after.principal ?? 0) - (before.principal ?? 0)]).toEqual([1000, 5500]);
  expect(await status(id)).toBe("delivered");
  expect(await rows("SELECT p.status,y.status payout FROM products p JOIN payouts y ON y.product_id=p.id WHERE y.order_id=$1 ORDER BY p.price", [id])).toEqual([{ status: "withdrawn", payout: "reversed" }, { status: "sold", payout: "pending" }]);
  expect(await rows("SELECT 1 FROM refunds WHERE order_id=$1", [id])).toHaveLength(0);
});

it("nos 7 dias devolve o dinheiro, inclusive de biquíni; depois não troca biquíni nem fora do prazo", async () => {
  const recent = await delivered(3, [10000], { names: ["Biquíni"] });
  await advanceReturn(buyer, recent.id, "request", "Não gostei", { kind: "regret" });
  await advanceReturn(admin, recent.id, "code", "REVERSA-1");
  await advanceReturn(admin, recent.id, "inspect", "Tudo certo");
  await advanceReturn(admin, recent.id, "refund", "");
  expect(await one("SELECT external_amount FROM refunds WHERE order_id=$1", [recent.id])).toEqual({ external_amount: 12500 });
  expect(await status(recent.id)).toBe("refunded");
  const late = await delivered(10, [10000, 10000], { names: ["Biquíni", "Saia"] });
  await expect(advanceReturn(buyer, late.id, "request", "Não gostei", { kind: "credit", items: late.items })).rejects.toThrow("biquínis");
  const old = await delivered(40, [10000]);
  await expect(advanceReturn(buyer, old.id, "request", "Não gostei", { kind: "credit", items: old.items })).rejects.toThrow("tipo de devolução");
});

it("troca não aceita volta o pedido e o repasse ao que eram, com o motivo", async () => {
  const { id, items } = await delivered(10, [10000]);
  await advanceReturn(buyer, id, "request", "Não serviu", { kind: "credit", items });
  await expect(advanceReturn(admin, id, "refuse", "Peça usada")).rejects.toThrow("etapa");
  await advanceReturn(buyer, id, "tracking", "BR123");
  await expect(advanceReturn(buyer, id, "refuse", "Peça usada")).rejects.toThrow("permissão");
  const before = await coins();
  await advanceReturn(admin, id, "refuse", "Peça com sinais de uso");
  expect([await status(id), (await returned(id)).status, await coins()]).toEqual(["delivered", "refused", before]);
  expect(await one("SELECT status FROM payouts WHERE order_id=$1", [id])).toEqual({ status: "pending" });
});

it("com repasse já liberado, credita a compradora e não tira da dona", async () => {
  const { id, items } = await delivered(20, [10000], { payout: "available" });
  await advanceReturn(buyer, id, "request", "Não serviu", { kind: "credit", items });
  await advanceReturn(buyer, id, "tracking", "BR124");
  await advanceReturn(admin, id, "inspect", "Tudo certo");
  const [ownerBefore, before] = [(await balances(owner.id)).financial, await coins()];
  await advanceReturn(admin, id, "refund", "");
  expect([(await balances(owner.id)).financial, await coins()]).toEqual([ownerBefore, before + 6500]);
  expect(await status(id)).toBe("refunded");
});

it("sem saldo no SuperFrete, não emite a etiqueta e deixa tentar de novo", async () => {
  const { id } = await delivered(2, [10000]);
  await advanceReturn(buyer, id, "request", "Não gostei", { kind: "regret" });
  balance = 5;
  await expect(issueReturnLabel(buyer, id)).rejects.toThrow("Nossa equipe foi avisada");
  expect(count("/cart")).toBe(0);
  balance = 500;
  await issueReturnLabel(buyer, id);
  expect((await returned(id)).label_status).toBe("issued");
});

it("a migração pode rodar de novo sem erro", async () => {
  const db = await database() as Awaited<ReturnType<typeof database>> & { exec: (sql: string) => Promise<unknown> };
  await db.exec(RETURN_REQUESTS_SQL);
});
