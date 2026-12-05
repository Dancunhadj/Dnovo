import { assertPermission, type User } from "./auth";
import { database, one, rows } from "./db";
import { audit, balances, transfer } from "./workflow";

export const withdrawalLabels = {
  requested: "Solicitado",
  validating: "Em validação",
  approved: "Aprovado",
  processing: "Em processamento",
  paid: "Pago em sandbox",
  rejected: "Rejeitado",
  cancelled: "Cancelado",
  failed: "Falha simulada",
};

type State = keyof typeof withdrawalLabels;
export type Withdrawal = {
  id: string;
  customer_id: string;
  amount: number;
  status: State;
  created_at: string;
};

export const withdrawalActions = {
  validating: "Iniciar validação",
  approved: "Aprovar",
  processing: "Iniciar processamento",
  paid: "Simular pagamento",
  rejected: "Rejeitar",
  cancelled: "Cancelar",
  failed: "Simular falha",
};

export type WithdrawalAction = keyof typeof withdrawalActions;
const transitions: Partial<Record<State, readonly WithdrawalAction[]>> = {
  requested: ["validating", "cancelled"],
  validating: ["approved", "rejected", "cancelled"],
  approved: ["processing", "cancelled"],
  processing: ["paid", "failed"],
};

export function nextWithdrawalActions(withdrawal: Withdrawal, operator: boolean) {
  return (transitions[withdrawal.status] ?? []).filter(action =>
    operator ? action !== "cancelled" : action === "cancelled",
  );
}

function requireSandbox() {
  if (process.env.DNOVO_PAYMENT_SANDBOX !== "1") {
    throw new Error("Saques aguardam a ativação do provedor de repasses.");
  }
}

export async function requestWithdrawal(actor: User, amount: number, requestKey: string) {
  requireSandbox();
  if (!Number.isInteger(amount) || amount < 100 || amount > 100000000) {
    throw new Error("Valor de saque inválido.");
  }
  return (await database()).transaction(async tx => {
    await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE", [actor.id], tx);
    const existing = await one<Withdrawal>(
      "SELECT * FROM withdrawals WHERE customer_id=$1 AND request_key=$2",
      [actor.id, requestKey], tx,
    );
    if (existing) {
      if (existing.amount !== amount) throw new Error("Já existe uma solicitação com um valor diferente.");
      return existing;
    }

    if (((await balances(actor.id, tx)).financial ?? 0) < amount) {
      throw new Error("Saldo financeiro insuficiente para o saque.");
    }
    const withdrawal = await one<Withdrawal>(
      "INSERT INTO withdrawals(customer_id,amount,request_key) VALUES($1,$2,$3) RETURNING *",
      [actor.id, amount, requestKey], tx,
    );
    const { id } = withdrawal;
    await transfer(tx, "withdrawal:reserve:" + id, actor.id, "financial", "withdrawal_reserved", amount, id);
    await audit(tx, actor.id, "withdrawal", id, "requested", { amount });
    return withdrawal;
  });
}

export async function advanceWithdrawal(actor: User, id: string, target: WithdrawalAction) {
  requireSandbox();
  if (target !== "cancelled") assertPermission(actor, "finance");
  await (await database()).transaction(async tx => {
    const withdrawal = await one<Withdrawal>("SELECT * FROM withdrawals WHERE id=$1 FOR UPDATE", [id], tx);
    if (!withdrawal || (target === "cancelled" && withdrawal.customer_id !== actor.id)) {
      throw new Error("Solicitação de saque indisponível.");
    }
    if (withdrawal.status === target) return;
    if (!nextWithdrawalActions(withdrawal, target !== "cancelled").includes(target)) {
      throw new Error("A solicitação de saque não está na etapa exigida.");
    }
    const { customer_id, amount } = withdrawal;
    if (target === "paid") {
      await transfer(tx, "withdrawal:settle:" + id, customer_id, "withdrawal_reserved", "withdrawn", amount, id);
    }
    if (target === "rejected" || target === "cancelled" || target === "failed") {
      await transfer(tx, "withdrawal:restore:" + id, customer_id, "withdrawal_reserved", "financial", amount, id);
    }

    await rows("UPDATE withdrawals SET status=$2,updated_at=now() WHERE id=$1", [id, target], tx);
    await audit(tx, actor.id, "withdrawal", id, target, { before: withdrawal.status, amount });
  });
}
