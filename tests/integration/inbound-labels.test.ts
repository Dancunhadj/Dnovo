import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { User } from "../../lib/auth";
import { database, one, rows } from "../../lib/db";
import { cancelLabel, confirmLabelPayment, createLabel, dispatchLabel, issueLabel, issueWaitingLabels, lastLabelFailure, type InboundLabel } from "../../lib/inbound-labels";

let directory: string;
let seller: User;
let other: User;
let balance = 500;
let failCheckout = false;
let bought: string[] = [];
const calls: { path: string; body: Record<string, never> | null }[] = [];
const profile = JSON.stringify({ phone: "11987654321", cpf: "52998224725", postal: "30130010", street: "Rua da Bahia", number: "10", complement: "", district: "Centro", city: "Belo Horizonte", state: "MG" });
const count = (path: string) => calls.filter((c) => c.path === path).length;
const last = (path: string) => calls.filter((c) => c.path === path).at(-1)!.body as unknown as Record<string, Record<string, unknown>>;
const label = async (piece: string) => (await rows<InboundLabel>("SELECT * FROM inbound_labels ORDER BY created_at DESC")).find((l) => (l.pieces as string[]).includes(piece))!;
const piece = async () => (await one<{ id: string }>(`INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description,status)
  VALUES($1,'Casaco','Marca','Roupas','M','Marrom','Lã','Excelente','Casaco teste','PROPOSAL_ACCEPTED') RETURNING id`, [seller.id])).id;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-labels-"));
  Object.assign(process.env, { DNOVO_DATA_DIR: directory, DNOVO_DEMO: "0", DNOVO_PAYMENT_SANDBOX: "1", SUPERFRETE_TOKEN: "teste", SUPERFRETE_CEP_ORIGEM: "01001000" });
  vi.stubGlobal("fetch", async (url: string, init: { body?: string }) => {
    const path = new URL(url).pathname.replace("/api/v0", "");
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    if (path === "/user") return Response.json({ firstname: "D", lastname: "Novo", phone: "11987654321", document: "52998224725", email: "a@b.c", balance });
    if (path === "/user/addresses") return Response.json({ data: [{ postal_code: "01001-000", address: "Praça da Sé", number: "1", district: "Sé", city: "São Paulo", state: "SP" }] });
    if (path === "/cart") return Response.json({ id: "SF" + calls.length, price: 18 });
    if (path === "/checkout") {
      if (failCheckout) return Response.json({ message: "Sem saldo na carteira!" }, { status: 409 });
      bought.push(body.orders[0]);
      return Response.json({ success: true });
    }
    if (path.startsWith("/order/info/")) { const id = path.split("/").pop()!; return Response.json({ status: bought.includes(id) ? "released" : "pending", tracking: bought.includes(id) ? "BR" + id : "" }); }
    return Response.json([{ id: 1, name: "PAC", price: 18, delivery_time: 5, company: { name: "Correios" } }]);
  });
  const create = (email: string) => one<User>("INSERT INTO users(email,name,password,role,profile) VALUES($1,'Ana Teste','hash','cliente',$2) RETURNING id,email,name,role", [email, profile]);
  seller = await create("seller@example.test");
  other = await create("other@example.test");
});
beforeEach(() => { balance = 500; failCheckout = false; bought = []; calls.length = 0; });
afterAll(async () => { await (await database()).close(); await rm(directory, { recursive: true, force: true }); });

it("só compra a etiqueta depois do pagamento, uma única vez, no sentido vendedora → D Novo", async () => {
  const id = await piece();
  await createLabel(seller, [id], "1");
  const created = await label(id);
  expect(created).toMatchObject({ status: "pending", price: 1800 });
  expect(count("/cart")).toBe(0);
  await expect(confirmLabelPayment(created.id, "p1", 100, "sandbox")).rejects.toThrow("não corresponde");
  await Promise.all([confirmLabelPayment(created.id, "p1", 1800, "sandbox"), confirmLabelPayment(created.id, "p1", 1800, "sandbox")]);
  expect(await label(id)).toMatchObject({ status: "issued" });
  expect([count("/cart"), count("/checkout")]).toEqual([1, 1]);
  expect(last("/cart").from).toMatchObject({ postal_code: "30130010", name: "Ana Teste" });
  expect(last("/cart").to).toMatchObject({ postal_code: "01001000", document: "52998224725" });
  await expect(createLabel(seller, [id], "1")).rejects.toThrow("Já existe uma etiqueta");
  await expect(dispatchLabel(other, created.id)).rejects.toThrow("indisponível");
  await dispatchLabel(seller, created.id);
  expect(await one("SELECT status FROM submissions WHERE id=$1", [id])).toEqual({ status: "IN_TRANSIT" });
  expect(await label(id)).toMatchObject({ status: "dispatched" });
});

it("cobra mesmo sem saldo no SuperFrete, emite sozinha depois da recarga e não cobra de novo", async () => {
  const id = await piece();
  balance = 5;
  failCheckout = true;
  await createLabel(seller, [id], "1");
  const { id: labelId } = await label(id);
  await confirmLabelPayment(labelId, "p2", 1800, "sandbox");
  expect(await label(id)).toMatchObject({ status: "paid", payment_id: "p2" });
  expect(await issueWaitingLabels()).toBe(0);
  expect(count("/checkout")).toBe(1); // sem saldo, a fila nem tenta comprar
  balance = 500;
  failCheckout = false;
  expect(await issueWaitingLabels()).toBe(1);
  expect(await label(id)).toMatchObject({ status: "issued", payment_id: "p2", error: null });
  expect(count("/cart")).toBe(1);
  expect(await issueWaitingLabels()).toBe(0);
});

it("recusa peça de outra pessoa e registra a etapa da falha", async () => {
  const id = await piece();
  await expect(createLabel(other, [id], "1")).rejects.toThrow("peças próprias");
  expect(await label(id)).toBeUndefined();
  expect((await lastLabelFailure())?.etapa).toBe("registro");
});

it("mantém o pagamento quando o SuperFrete falha e reaproveita a etiqueta na nova tentativa", async () => {
  const id = await piece();
  await createLabel(seller, [id], "1");
  const { id: labelId } = await label(id);
  failCheckout = true;
  expect(await confirmLabelPayment(labelId, "p3", 1800, "sandbox")).toBe(true);
  expect(await label(id)).toMatchObject({ status: "paid", payment_id: "p3" });
  await expect(issueLabel(labelId)).rejects.toThrow("pagamento está confirmado");
  failCheckout = false;
  await issueLabel(labelId);
  expect(await label(id)).toMatchObject({ status: "issued", error: null });
  expect(count("/cart")).toBe(1);
  expect(bought).toHaveLength(1);
});

it("separa para reembolso o pagamento atrasado de uma etiqueta trocada", async () => {
  const id = await piece();
  await createLabel(seller, [id], "1");
  const first = await label(id);
  await cancelLabel(seller, first.id);
  await createLabel(seller, [id], "1");
  await confirmLabelPayment(first.id, "p4", 1800, "sandbox");
  expect(await one("SELECT status FROM inbound_labels WHERE id=$1", [first.id])).toEqual({ status: "refund_due" });
  expect(count("/cart")).toBe(0);
});

it("ignora ids que não são de etiqueta", async () => {
  expect(await confirmLabelPayment("00000000-0000-4000-8000-000000000000", "p5", 1800, "sandbox")).toBe(false);
});
