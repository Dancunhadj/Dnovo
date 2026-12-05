import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { User } from "../../lib/auth";
import { database, one, rows } from "../../lib/db";
import { advanceWithdrawal, requestWithdrawal } from "../../lib/withdrawals";
import { balances, transfer } from "../../lib/workflow";

let directory: string;
let customer: User;
let financial: User;
let other: User;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-withdrawals-"));
  process.env.DNOVO_DATA_DIR = directory;
  process.env.DNOVO_DEMO = "0";
  process.env.DNOVO_PAYMENT_SANDBOX = "1";

  const create = (email: string, role: User["role"]) => one<User>(
    "INSERT INTO users(email,name,password,role) VALUES($1,'Teste','hash',$2) RETURNING id,email,name,role",
    [email, role],
  );
  customer = await create("customer@example.test", "cliente");
  financial = await create("finance@example.test", "financeiro");
  other = await create("other@example.test", "cliente");

  await (await database()).transaction(async tx => {
    await transfer(tx, "fund-customer", customer.id, "company", "financial", 4000, "test");
    await transfer(tx, "fund-promo", customer.id, "company", "promo", 2000, "test");
    await transfer(tx, "fund-other", other.id, "company", "financial", 1000, "test");
  });
});

afterAll(async () => {
  if (!directory) return;
  await (await database()).close();
  await rm(directory, { recursive: true, force: true });
});

it("reserva uma vez por chave e conserva os créditos promocionais", async () => {
  const key = randomUUID();
  const [first, duplicate] = await Promise.all([
    requestWithdrawal(customer, 3000, key),
    requestWithdrawal(customer, 3000, key),
  ]);
  expect(first.id).toBe(duplicate.id);
  await expect(requestWithdrawal(customer, 2500, key)).rejects.toThrow("valor diferente");
  expect(await balances(customer.id)).toMatchObject({ financial: 1000, withdrawal_reserved: 3000, promo: 2000 });
  await expect(requestWithdrawal(customer, 1200, randomUUID())).rejects.toThrow("Saldo financeiro insuficiente");

  await expect(advanceWithdrawal(other, first.id, "cancelled")).rejects.toThrow("indisponível");
  await expect(advanceWithdrawal(customer, first.id, "validating")).rejects.toThrow("permissão");
  await expect(advanceWithdrawal(financial, first.id, "paid")).rejects.toThrow("etapa");

  for (const action of ["validating", "approved", "processing"] as const) {
    await advanceWithdrawal(financial, first.id, action);
  }
  await Promise.all([
    advanceWithdrawal(financial, first.id, "paid"),
    advanceWithdrawal(financial, first.id, "paid"),
  ]);
  expect(await balances(customer.id)).toMatchObject({ financial: 1000, withdrawn: 3000, withdrawal_reserved: 0, promo: 2000 });
  expect(await rows("SELECT id FROM ledger WHERE id=$1", ["withdrawal:settle:" + first.id])).toHaveLength(1);
});

it("serializa retiradas concorrentes e devolve a reserva em caso de cancelamento", async () => {
  const results = await Promise.allSettled([
    requestWithdrawal(other, 800, randomUUID()),
    requestWithdrawal(other, 700, randomUUID()),
  ]);
  const winner = results.find(result => result.status === "fulfilled");
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  if (!winner) throw new Error("Nenhuma solicitação registrada");
  await advanceWithdrawal(other, winner.value.id, "cancelled");
  expect(await balances(other.id)).toMatchObject({ financial: 1000, withdrawal_reserved: 0 });
});

it("restaura o saldo uma única vez se o pagamento falhar", async () => {
  const withdrawal = await requestWithdrawal(other, 900, randomUUID());
  for (const action of ["validating", "approved", "processing", "failed", "failed"] as const) {
    await advanceWithdrawal(financial, withdrawal.id, action);
  }
  expect(await balances(other.id)).toMatchObject({ financial: 1000, withdrawal_reserved: 0 });
  expect(await rows("SELECT id FROM audit WHERE entity_id=$1 AND action='failed'", [withdrawal.id])).toHaveLength(1);
});

it("desabilita o fluxo quando o sandbox está desligado", async () => {
  process.env.DNOVO_PAYMENT_SANDBOX = "0";
  try {
    await expect(requestWithdrawal(other, 900, randomUUID())).rejects.toThrow("provedor");
  } finally {
    process.env.DNOVO_PAYMENT_SANDBOX = "1";
  }
});
