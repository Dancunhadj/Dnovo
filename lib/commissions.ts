import type { User } from "./auth";
import { assertPermission } from "./auth";
import { database, one, rows, type Queryable } from "./db";
import { options, share, type Option } from "../domain/rules";

export type CommissionNotice = {
  id: string; kind: "sale" | "negotiation"; reference: string; title: string; detail: string;
  base_amount: number; commission: number; payee_id: string | null; payee_name: string | null;
  status: "pending" | "paid"; created_at: string; paid_at: string | null; paid_by_name: string | null;
};

const percent = (bps: number) => (bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";

/** Uma notificação por peça vendida, criada quando o pagamento do pedido é confirmado. */
export async function noticeSale(tx: Queryable, orderId: string, item: { product_id: string; price: number; mode: string; commission_bps: number; agreement_id?: string | null }) {
  // Peça do próprio brechó: não há comissão a pagar.
  if (item.mode === "own" && item.commission_bps === 0) return;
  const info = await one<{ name: string; brand: string; author_id: string | null; owner_name: string | null }>(
    `SELECT p.name,p.brand,pr.author_id,o.name owner_name FROM products p
      LEFT JOIN agreements a ON a.id=p.agreement_id LEFT JOIN proposals pr ON pr.id=a.proposal_id LEFT JOIN users o ON o.id=p.owner_id
      WHERE p.id=$1`, [item.product_id], tx);
  const commission = share(item.price, item.commission_bps);
  const consigned = item.mode === "consigned";
  const detail = [
    `Pedido #${orderId.slice(0, 8)} · ${consigned ? "Consignada" : "Estoque próprio"}`,
    `Comissão de ${percent(item.commission_bps)} sobre a venda`,
    consigned && info?.owner_name ? `Repasse à consignante (${info.owner_name}) após a liberação` : "",
  ].filter(Boolean).join(" · ");
  await rows(
    `INSERT INTO commission_notices(kind,reference,title,detail,base_amount,commission,payee_id) VALUES('sale',$1,$2,$3,$4,$5,$6) ON CONFLICT(kind,reference) DO NOTHING`,
    [orderId + ":" + item.product_id, `Venda concluída: ${info?.name ?? "peça"}${info?.brand ? " · " + info.brand : ""}`, detail, item.price, commission, info?.author_id ?? null], tx);
}

/** Notificação quando a negociação de uma peça é finalizada (proposta aceita e confirmada). */
export async function noticeNegotiation(tx: Queryable, item: { id: string; name: string; brand: string }, proposal: { id: string; resale: number; direct: number; commission_bps: number }, option: Option) {
  const author = await one<{ author_id: string }>("SELECT author_id FROM proposals WHERE id=$1", [proposal.id], tx);
  const direct = option.startsWith("direct");
  const base = direct ? proposal.direct : proposal.resale;
  const detail = [
    options[option].replace(/^OPÇÃO [A-D] — /, ""),
    direct ? "Valor da compra direta" : `Preço de revenda acordado · comissão de ${percent(proposal.commission_bps)} na venda`,
  ].join(" · ");
  await rows(
    `INSERT INTO commission_notices(kind,reference,title,detail,base_amount,commission,payee_id) VALUES('negotiation',$1,$2,$3,$4,$5,$6) ON CONFLICT(kind,reference) DO NOTHING`,
    [item.id, `Negociação finalizada: ${item.name} · ${item.brand}`, detail, base, share(base, proposal.commission_bps), author?.author_id ?? null], tx);
}

export async function pendingCommissions() {
  try {
    const row = await one<{ n: number; total: number }>("SELECT count(*)::int n,COALESCE(sum(commission),0)::int total FROM commission_notices WHERE status='pending'");
    return { count: row?.n ?? 0, total: row?.total ?? 0 };
  } catch {
    return { count: 0, total: 0 };
  }
}

export async function listCommissions(status: "pending" | "paid" | "all" = "pending") {
  return rows<CommissionNotice>(
    `SELECT n.*,u.name payee_name,b.name paid_by_name FROM commission_notices n LEFT JOIN users u ON u.id=n.payee_id LEFT JOIN users b ON b.id=n.paid_by
      WHERE ($1='all' OR n.status=$1) ORDER BY n.created_at DESC LIMIT 500`, [status]);
}

export async function markCommissionPaid(actor: User, id: string) {
  assertPermission(actor, "finance");
  await (await database()).transaction(async (tx) => {
    const updated = await one<{ id: string }>("UPDATE commission_notices SET status='paid',paid_at=now(),paid_by=$2 WHERE id=$1 AND status='pending' RETURNING id", [id, actor.id], tx);
    if (!updated) throw new Error("Notificação já paga ou inexistente.");
    await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,'commission',$2,'paid','{}')", [actor.id, id], tx);
  });
}
