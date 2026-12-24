import { assertPermission, permitted, type User } from "./auth";
import { database, one, rows, type Queryable } from "./db";
import type { Order } from "./shop";
import { audit, balances, transfer } from "./workflow";
import { sendMail } from "./mailer";
import { labelTracking, purchaseLabel, senderFrom } from "./inbound-labels";
import { labelAccount, PIECES_PER_BOX, quoteShipping } from "./shipping";
import { isPaymentEnabled, refundMercadoPagoPayment } from "./payments/mercadopago";
import { brl, date, share } from "../domain/rules";
import { EXCHANGE_SHIPPING_CENTS, exchangeUntil, isExchangeable, paidFor, returnKindNames, returnKinds, type ReturnKind } from "../domain/returns";

export type BuyerReturn = {
  order_id: string; original_order_status: string; reason: string; tracking: string | null; inspection: string | null; status: string; created_at: string;
  kind: ReturnKind; items: string[] | null; credit_amount: number | null; posting_code: string | null; superfrete_id: string | null; label_status: string | null;
};
export type ReturnPiece = { product_id: string; name: string; item: string; sku: string; price: number };
/** Pedido com a data em que o pagamento foi confirmado, de onde conta o prazo da troca. */
export type Purchase = Order & { paid_at: string };
const PAID_AT_SQL = "COALESCE((SELECT min(e.received_at) FROM payment_events e WHERE e.order_id=o.id),o.created_at) paid_at";
export const purchase = (id: string, tx?: Queryable) => one<Purchase>(`SELECT o.*,${PAID_AT_SQL} FROM orders o WHERE o.id=$1`, [id], tx);
export const returnPieces = (orderId: string, tx?: Queryable) => rows<ReturnPiece>(
  "SELECT i.product_id,p.name,p.item,p.sku,i.price FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=$1 ORDER BY p.name", [orderId], tx);

/** O que dá para pedir neste pedido: a troca só entra se houver peça que aceite troca e valha mais que o envio. */
export function availableKinds(order: Purchase, pieces: ReturnPiece[]) {
  const tradable = pieces.filter(isExchangeable);
  return returnKinds(order).filter((kind) => kind !== "credit" || (tradable.length > 0 && paidFor(order, pieces, tradable) > EXCHANGE_SHIPPING_CENTS));
}

export type PurchaseRow = Pick<Purchase, "id" | "status" | "subtotal" | "discount" | "created_at" | "delivered_at" | "paid_at"> & {
  kinds: ReturnKind[]; names: string[]; returned: BuyerReturn | null;
};
/** Compras da cliente, com o que cada uma permite devolver e a devolução em andamento. */
export async function listPurchases(userId: string): Promise<PurchaseRow[]> {
  const [orders, pieces, returned] = await Promise.all([
    rows<Purchase>(`SELECT o.*,${PAID_AT_SQL} FROM orders o WHERE o.user_id=$1 ORDER BY o.created_at DESC`, [userId]),
    rows<ReturnPiece & { order_id: string }>("SELECT i.order_id,i.product_id,p.name,p.item,p.sku,i.price FROM order_items i JOIN products p ON p.id=i.product_id JOIN orders o ON o.id=i.order_id WHERE o.user_id=$1 ORDER BY p.name", [userId]),
    rows<BuyerReturn>("SELECT r.* FROM buyer_returns r JOIN orders o ON o.id=r.order_id WHERE o.user_id=$1", [userId]),
  ]);
  const enabled = isPaymentEnabled();
  return orders.map((order) => {
    const own = pieces.filter((p) => p.order_id === order.id);
    const current = returned.find((r) => r.order_id === order.id) ?? null;
    return { ...order, names: own.map((p) => p.name), returned: current, kinds: enabled && !current ? availableKinds(order, own) : [] };
  });
}

/** Devoluções que ainda esperam alguém da equipe ou da cliente. */
export const openReturns = () => rows<{ order_id: string; kind: ReturnKind; status: string; created_at: string; name: string }>(
  `SELECT r.order_id,r.kind,r.status,r.created_at,u.name FROM buyer_returns r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=o.user_id
   WHERE r.status IN ('requested','in_transit','inspected') ORDER BY r.created_at`);

type RequestInput = { kind?: ReturnKind; items?: string[] };
export async function advanceReturn(actor: User, orderId: string, action: string, value: string, input: RequestInput = {}) {
  if (!isPaymentEnabled()) throw new Error("Fluxo de devolução indisponível.");
  const mail = await (await database()).transaction(async (tx) => {
    await one("SELECT id FROM orders WHERE id=$1 FOR UPDATE", [orderId], tx);
    const order = await purchase(orderId, tx);
    if (!order) throw new Error("Pedido indisponível.");
    if (action === "inspect" || action === "refuse") assertPermission(actor, "inspect");
    else if (action === "code") assertPermission(actor, "ship");
    else if (action === "refund") assertPermission(actor, "finance");
    else if (order.user_id !== actor.id) throw new Error("Pedido indisponível.");
    const returned = await one<BuyerReturn>("SELECT * FROM buyer_returns WHERE order_id=$1", [orderId], tx);
    let message: string | null = null;
    if (action === "request" && !returned) message = await request(tx, order, value, input);
    else if (action === "code" && returned?.status === "requested" && returned.kind !== "cancel" && !returned.label_status && /^[\w -]{4,70}$/.test(value)) {
      await rows("UPDATE buyer_returns SET posting_code=$2 WHERE order_id=$1", [orderId, value], tx);
      message = `O código de postagem da sua devolução é ${value}. Leve o pacote a uma agência dos Correios e informe esse código.`;
    } else if (action === "tracking" && returned?.status === "requested" && returned.original_order_status !== "paid" && /^[\w -]{4,70}$/.test(value)) {
      assertPostingTime(returned, order);
      await rows("UPDATE buyer_returns SET status='in_transit',tracking=$2 WHERE order_id=$1", [orderId, value], tx);
    } else if (action === "inspect" && isWithStaff(returned) && value.length >= 4) {
      await rows("UPDATE buyer_returns SET status='inspected',inspection=$2 WHERE order_id=$1", [orderId, value], tx);
    } else if (action === "refuse" && isWithStaff(returned) && value.length >= 4) {
      await rows("UPDATE buyer_returns SET status='refused',inspection=$2 WHERE order_id=$1", [orderId, value], tx);
      await rows("UPDATE orders SET status=$2 WHERE id=$1", [orderId, returned!.original_order_status], tx);
      await rows("UPDATE payouts SET status='pending' WHERE order_id=$1 AND status='blocked'", [orderId], tx);
      message = `Sua devolução não foi aceita. Motivo: ${value}\n\nSe tiver dúvidas, escreva para site@dnovo.com.br.`;
    } else if (action === "refund" && returned?.status === "inspected") {
      message = returned.kind === "credit" ? await giveCredit(tx, order, returned) : await refund(tx, order, returned);
    } else if (action === "refund" && ["refunded", "credited"].includes(returned?.status ?? "")) return null;
    else throw new Error("A devolução não está na etapa exigida.");
    await audit(tx, actor.id, "order", orderId, "return." + action, action === "request" ? { kind: input.kind ?? "cancel" } : {});
    return message && { message, userId: order.user_id };
  });
  if (!mail) return;
  const customer = await one<{ email: string; name: string }>("SELECT email,name FROM users WHERE id=$1", [mail.userId]);
  const number = orderId.slice(0, 8);
  void sendMail({ to: customer.email, subject: `Devolução do pedido #${number} — D Novo`, text: `Olá, ${customer.name}!\n\n${mail.message}\n\nAcompanhe em https://dnovo.com.br/pedidos/${orderId}` });
  if (action === "request") void sendMail({ to: "site@dnovo.com.br", subject: `Nova devolução: pedido #${number}`, text: `${customer.name} pediu: ${returnKindNames[input.kind ?? "cancel"]}.\nMotivo: ${value}\n\nhttps://dnovo.com.br/pedidos/${orderId}` });
}

/** Pacote postado (ou pedido que nem saiu): a equipe já pode conferir. */
const isWithStaff = (r?: BuyerReturn) => r?.status === "in_transit" || (r?.status === "requested" && (r.original_order_status === "paid" || Boolean(r.label_status || r.posting_code)));

function assertPostingTime(returned: BuyerReturn, order: Purchase) {
  if (returned.kind === "credit" && new Date() > exchangeUntil(order)) throw new Error(`O prazo para postar esta troca terminou em ${date(exchangeUntil(order))}.`);
}

async function request(tx: Queryable, order: Purchase, reason: string, input: RequestInput) {
  if (reason.length < 4) throw new Error("Conte o motivo da devolução.");
  const pieces = await returnPieces(order.id, tx);
  const kinds = availableKinds(order, pieces);
  if (!kinds.length) throw new Error("O prazo para devolver este pedido pelo site terminou. Escreva para site@dnovo.com.br.");
  const kind = input.kind ?? (order.status === "paid" ? "cancel" : undefined);
  if (!kind || !kinds.includes(kind)) throw new Error("Escolha o tipo de devolução.");
  const chosen = kind === "credit" ? pieces.filter((p) => input.items?.includes(p.product_id)) : pieces;
  if (!chosen.length) throw new Error("Escolha as peças da troca.");
  let credit: number | null = null;
  if (kind === "credit") {
    if (!chosen.every(isExchangeable)) throw new Error("Não aceitamos trocas de maiôs, biquínis e pijamas.");
    credit = paidFor(order, pieces, chosen) - EXCHANGE_SHIPPING_CENTS;
    if (credit <= 0) throw new Error(`O valor das peças precisa passar de ${brl(EXCHANGE_SHIPPING_CENTS)}, o custo do envio.`);
  }
  const ids = chosen.map((p) => p.product_id);
  await rows("INSERT INTO buyer_returns(order_id,original_order_status,reason,kind,items,credit_amount) VALUES($1,$2,$3,$4,$5,$6)", [order.id, order.status, reason, kind, JSON.stringify(ids), credit], tx);
  await rows("UPDATE orders SET status='return_requested' WHERE id=$1", [order.id], tx);
  await rows("UPDATE payouts SET status='blocked' WHERE order_id=$1 AND status='pending' AND product_id=ANY($2::uuid[])", [order.id, ids], tx);
  if (kind === "cancel") return "Recebemos o seu pedido de cancelamento. Nossa equipe vai conferir e reembolsar o pagamento.";
  return `Recebemos a sua solicitação: ${returnKindNames[kind]}. Gere a etiqueta de postagem na página do pedido, na área de devolução.`
    + (kind === "credit" ? ` Poste o pacote até ${date(exchangeUntil(order))}. Depois da conferência, você recebe ${brl(credit!)} em DNovoCoin.` : " O envio é por nossa conta.");
}

type PayoutRow = { id: string; owner_id: string; status: string; amount: number };
/** Cancela o repasse das peças devolvidas. Um repasse já liberado fica com a dona, e o D Novo assume a peça. */
async function reversePayouts(tx: Queryable, order: Order, returned: BuyerReturn, ids: string[]) {
  const payouts = await rows<PayoutRow>("SELECT id,owner_id,status,amount FROM payouts WHERE order_id=$1 AND product_id=ANY($2::uuid[]) FOR UPDATE", [order.id, ids], tx);
  const released = payouts.filter((p) => p.status === "available");
  if (released.length && !["credit", "defect"].includes(returned.kind)) throw new Error("Um repasse já foi liberado. Registre a ocorrência para conciliação financeira manual.");
  for (const payout of released) await audit(tx, null, "order", order.id, "return.payout_kept", { payout: payout.id, amount: payout.amount });
  for (const payout of payouts.filter((p) => p.status === "blocked")) {
    await transfer(tx, "refund:payout:" + payout.id, payout.owner_id, "pending", "company", payout.amount, order.id);
    await rows("UPDATE payouts SET status='reversed' WHERE id=$1", [payout.id], tx);
  }
}
/** Tira da carteira o cashback das peças devolvidas, até onde houver bônus. */
async function clawbackCashback(tx: Queryable, order: Order, amount: number) {
  const clawback = Math.min(amount, Math.max(0, (await balances(order.user_id, tx)).promo ?? 0));
  await transfer(tx, "refund:cashback:" + order.id, order.user_id, "promo", "company", clawback, order.id);
}
/** A peça fica fora do catálogo até a nova conferência operacional. */
const withdrawPieces = (tx: Queryable, ids: string[]) => rows("UPDATE products SET status='withdrawn' WHERE status='sold' AND id=ANY($1::uuid[])", [ids], tx);
const orderCredits = (tx: Queryable, orderId: string) => rows<{ account: string; amount: number }>("SELECT account,amount FROM order_credits WHERE order_id=$1", [orderId], tx);

/** Devolve o pedido inteiro: dinheiro pelo meio de pagamento e créditos para a conta de origem. */
async function refund(tx: Queryable, order: Purchase, returned: BuyerReturn) {
  const ids = (await returnPieces(order.id, tx)).map((p) => p.product_id);
  await reversePayouts(tx, order, returned, ids);
  for (const credit of await orderCredits(tx, order.id)) {
    await transfer(tx, "refund:" + order.id + ":" + credit.account, order.user_id, "company", credit.account, credit.amount, order.id);
  }
  await clawbackCashback(tx, order, order.cashback_amount ?? 0);
  await withdrawPieces(tx, ids);
  await rows("UPDATE buyer_returns SET status='refunded' WHERE order_id=$1", [order.id], tx);
  await rows("UPDATE orders SET status='refunded' WHERE id=$1", [order.id], tx);
  const provider = order.external_amount === 0 ? "credits" : order.payment_provider === "mercadopago" ? "mercadopago" : "sandbox";
  await rows("INSERT INTO refunds(order_id,external_amount,provider) VALUES($1,$2,$3)", [order.id, order.external_amount, provider], tx);
  if (provider === "mercadopago") {
    if (!order.provider_payment_id) throw new Error("Pagamento externo não localizado para reembolso.");
    await refundMercadoPagoPayment(order.provider_payment_id, "refund-" + order.id);
  }
  return `O reembolso do seu pedido foi confirmado${order.external_amount ? `: ${brl(order.external_amount)} voltam pelo mesmo meio de pagamento` : ""}. DNovoCoin e saldo usados na compra voltam para a sua carteira.`;
}

/** Credita a troca em DNovoCoin. A parte paga com bônus volta como bônus, para não mudar as regras de uso dele. */
async function giveCredit(tx: Queryable, order: Purchase, returned: BuyerReturn) {
  const pieces = await returnPieces(order.id, tx);
  const chosen = pieces.filter((p) => returned.items?.includes(p.product_id));
  const ids = chosen.map((p) => p.product_id);
  const credit = returned.credit_amount;
  if (!credit || !ids.length) throw new Error("A troca não tem valor registrado.");
  await reversePayouts(tx, order, returned, ids);
  const total = pieces.reduce((sum, p) => sum + p.price, 0);
  const proportion = Math.round(chosen.reduce((sum, p) => sum + p.price, 0) * 10000 / total);
  await clawbackCashback(tx, order, share(order.cashback_amount ?? 0, proportion));
  const promoPaid = (await orderCredits(tx, order.id)).find((c) => c.account === "promo")?.amount ?? 0;
  const promo = Math.min(credit, share(promoPaid, proportion));
  await transfer(tx, "exchange:promo:" + order.id, order.user_id, "company", "promo", promo, order.id);
  await transfer(tx, "exchange:principal:" + order.id, order.user_id, "company", "principal", credit - promo, order.id);
  await withdrawPieces(tx, ids);
  await rows("UPDATE buyer_returns SET status='credited' WHERE order_id=$1", [order.id], tx);
  await rows("UPDATE orders SET status=$2 WHERE id=$1", [order.id, ids.length === pieces.length ? "refunded" : returned.original_order_status], tx);
  return `Recebemos e conferimos a sua troca. ${brl(credit)} já estão na sua carteira em DNovoCoin.`;
}

/** A cliente gera a etiqueta de postagem. O D Novo paga no SuperFrete; na troca, os R$ 35 já saem do crédito. */
export async function issueReturnLabel(actor: User, orderId: string) {
  const order = await purchase(orderId);
  if (!order || order.user_id !== actor.id) throw new Error("Pedido indisponível.");
  const returned = await one<BuyerReturn>("SELECT * FROM buyer_returns WHERE order_id=$1", [orderId]);
  if (returned?.status !== "requested" || returned.kind === "cancel" || returned.posting_code) throw new Error("A devolução não está na etapa exigida.");
  if (returned.label_status === "issued") return;
  assertPostingTime(returned, order);
  const pieces = (await returnPieces(orderId)).filter((p) => !returned.items || returned.items.includes(p.product_id));
  const sender = senderFrom(actor.name, actor.email, (await one<{ profile: unknown }>("SELECT profile FROM users WHERE id=$1", [actor.id]))?.profile);
  if (!sender) throw new Error("Complete nome e sobrenome, telefone e endereço em Meus dados para gerar a etiqueta.");
  const claimed = await one(`UPDATE buyer_returns SET label_status='issuing',label_at=now() WHERE order_id=$1 AND status='requested'
    AND (label_status IS NULL OR (label_status='issuing' AND label_at<now()-make_interval(mins=>3))) RETURNING order_id`, [orderId]);
  if (!claimed) throw new Error("A etiqueta já está sendo gerada. Atualize a página em alguns instantes.");
  try {
    if (pieces.length > PIECES_PER_BOX) throw new Error(`Mais de ${PIECES_PER_BOX} peças: enviar o código manualmente`);
    const options = await quoteShipping(sender.postal_code, pieces.length, "entrada");
    const option = options.find((o) => o.company === "Correios") ?? options[0];
    const account = await labelAccount();
    if (account.balanceCents !== null && account.balanceCents < option.priceCents && !returned.superfrete_id) throw new Error("Saldo insuficiente na carteira do SuperFrete");
    await purchaseLabel({
      superfreteId: returned.superfrete_id, sender, service: option.id, tag: orderId,
      products: async () => pieces.map((p) => ({ name: p.name, value: p.price })),
      save: (id) => rows("UPDATE buyer_returns SET superfrete_id=$2 WHERE order_id=$1", [orderId, id]),
    });
    await rows("UPDATE buyer_returns SET label_status='issued' WHERE order_id=$1", [orderId]);
    await audit(await database(), actor.id, "order", orderId, "return.label", { price: option.priceCents, service: option.name });
  } catch (error) {
    const detail = error instanceof Error ? error.message + ("detail" in error && error.detail ? ` (${error.detail})` : "") : "erro desconhecido";
    console.error("[dnovo:devolucao] Falha ao gerar a etiqueta.", orderId, detail);
    await rows("UPDATE buyer_returns SET label_status=NULL WHERE order_id=$1 AND label_status='issuing'", [orderId]);
    void sendMail({ to: "site@dnovo.com.br", subject: `Devolução sem etiqueta: pedido #${orderId.slice(0, 8)}`, text: `A cliente tentou gerar a etiqueta de devolução e não conseguiu. Motivo: ${detail}.\n\nRegistre um código de postagem em https://dnovo.com.br/pedidos/${orderId}` });
    throw new Error("Não foi possível gerar a etiqueta agora. Nossa equipe foi avisada e vai enviar o código de postagem.");
  }
}

/** Rastreio da etiqueta de devolução; sai pouco depois da compra. */
export const returnTracking = async (returned: BuyerReturn) => returned.tracking
  ?? (returned.superfrete_id && returned.label_status === "issued" ? await labelTracking(returned.superfrete_id).catch(() => null) : null);

/** "Já postei" com a etiqueta do site: usa o rastreio dela. */
export async function postReturn(actor: User, orderId: string) {
  const returned = await one<BuyerReturn>("SELECT r.* FROM buyer_returns r JOIN orders o ON o.id=r.order_id WHERE r.order_id=$1 AND o.user_id=$2", [orderId, actor.id]);
  if (!returned) throw new Error("Pedido indisponível.");
  const tracking = await returnTracking(returned);
  if (!tracking) throw new Error("O código de rastreamento ainda não saiu. Tente de novo em alguns minutos.");
  await advanceReturn(actor, orderId, "tracking", tracking);
}

/** Etiqueta de devolução para impressão: só a compradora e a equipe. */
export async function printableReturn(actor: User, orderId: string) {
  const found = await one<BuyerReturn & { user_id: string }>("SELECT r.*,o.user_id FROM buyer_returns r JOIN orders o ON o.id=r.order_id WHERE r.order_id=$1 AND r.label_status='issued'", [orderId]);
  return found && (found.user_id === actor.id || permitted(actor, "ship")) ? found : null;
}
