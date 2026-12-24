/**
 * Etiqueta de envio de quem vende até o D Novo. A vendedora paga o frete no site (Mercado Pago) e só então
 * a etiqueta é comprada com o saldo da conta SuperFrete do D Novo.
 */
import { database, one, rows, type Queryable } from "./db";
import type { User } from "./auth";
import { audit, dispatchBatch } from "./workflow";
import { sendMail } from "./mailer";
import { readProfile } from "../domain/customer";
import { createCheckoutPreference, isMercadoPagoConfigured, isPaymentEnabled } from "./payments/mercadopago";
import { labelAccount, onlyDigits, PIECES_PER_BOX, quoteShipping, STANDARD_BOX, superfrete } from "./shipping";

export type LabelStatus = "pending" | "cancelled" | "paid" | "issuing" | "issued" | "dispatched" | "refund_due";
export type InboundLabel = {
  id: string; owner_id: string; pieces: string[] | string; service: string; service_name: string; company: string; price: number; sender: Sender | string;
  status: LabelStatus; expires_at: string; checkout_url: string | null; payment_id: string | null; superfrete_id: string | null;
  tracking: string | null; error: string | null; created_at: string;
};
type Sender = { name: string; address: string; number: string; complement: string; district: string; city: string; state_abbr: string; postal_code: string; phone: string; email: string };

const PAYMENT_MINUTES = 30;
const parse = <T,>(value: T | string): T => typeof value === "string" ? JSON.parse(value) as T : value;
export const labelPieces = (label: Pick<InboundLabel, "pieces">) => parse<string[]>(label.pieces);
/** Etiqueta que ainda vale: paga, emitida ou aguardando um pagamento dentro do prazo. */
export const isLive = (l: Pick<InboundLabel, "status" | "expires_at">) =>
  ["paid", "issuing", "issued", "dispatched"].includes(l.status) || (l.status === "pending" && new Date(l.expires_at).getTime() > Date.now());

/** Dados do remetente a partir da ficha. Devolve null se faltar algo que a transportadora exige. */
export function senderFrom(name: string, email: string, raw: unknown): Sender | null {
  const p = readProfile(raw);
  const fullName = name.trim().replace(/\s+/g, " ");
  if (!fullName.includes(" ") || !p.street || !p.district || !p.city || !/^[A-Z]{2}$/.test(p.state ?? "") || onlyDigits(p.postal).length !== 8 || onlyDigits(p.phone).length < 10) return null;
  return {
    name: fullName.slice(0, 32), address: p.street.slice(0, 50), number: (p.number || "S/N").slice(0, 10), complement: (p.complement ?? "").slice(0, 20),
    district: p.district.slice(0, 50), city: p.city.slice(0, 50), state_abbr: p.state!, postal_code: onlyDigits(p.postal), phone: onlyDigits(p.phone), email,
  };
}

const ownerLabels = (owner: string, tx?: Queryable) => rows<InboundLabel>("SELECT * FROM inbound_labels WHERE owner_id=$1 ORDER BY created_at DESC", [owner], tx);
const overlaps = (label: InboundLabel, pieces: string[]) => labelPieces(label).some((id) => pieces.includes(id));
/** Trava a pessoa e confere se as peças são dela e aguardam envio. */
async function shippable(tx: Queryable, owner: string, pieces: string[]) {
  const found = await rows<{ id: string }>("SELECT id FROM submissions WHERE owner_id=$1 AND status='PROPOSAL_ACCEPTED'", [owner], tx);
  return pieces.every((id) => found.some((f) => f.id === id));
}

type Stage = "dados" | "frete" | "conta_superfrete" | "registro" | "mercado_pago";
const UNAVAILABLE = "A compra de etiqueta está indisponível no momento. Tente mais tarde ou envie por conta própria.";

/** Quanto a carteira do SuperFrete cobre agora (null = desconhecido). Não impede o pagamento: só avisa que a etiqueta pode demorar. */
export async function labelBalance(): Promise<number | null> {
  try { return (await labelAccount()).balanceCents; } catch { return null; }
}

/** Última falha ao abrir o pagamento de uma etiqueta, para /api/health (só a etapa, sem dados da pessoa). */
export async function lastLabelFailure() {
  const failure = await one<{ detail: { stage?: string } | string; created_at: string }>("SELECT detail,created_at FROM audit WHERE entity='inbound_label' AND action='payment.failed' ORDER BY created_at DESC LIMIT 1");
  return failure ? { em: failure.created_at, etapa: parse<{ stage?: string }>(failure.detail).stage ?? null } : null;
}

/** Recalcula o frete no servidor, registra a etiqueta e abre a cobrança. Devolve a URL de pagamento (null no sandbox). */
export async function createLabel(user: User, ids: string[], service: string): Promise<string | null> {
  const progress: { stage: Stage } = { stage: "dados" };
  try { return await openLabelPayment(user, ids, service, progress); }
  catch (error) {
    const message = error instanceof Error ? error.message : "erro desconhecido";
    console.error("[dnovo:etiqueta] Falha ao abrir o pagamento.", progress.stage, message);
    await audit(await database(), user.id, "inbound_label", user.id, "payment.failed", { stage: progress.stage, message: message.slice(0, 300) }).catch(() => {});
    throw error;
  }
}

async function openLabelPayment(user: User, ids: string[], service: string, progress: { stage: Stage }): Promise<string | null> {
  if (!isPaymentEnabled()) throw new Error("A compra de etiqueta está indisponível no momento.");
  const pieces = [...new Set(ids)];
  if (!pieces.length) throw new Error("Escolha as peças que vão na caixa.");
  if (pieces.length > PIECES_PER_BOX) throw new Error(`Cada etiqueta leva até ${PIECES_PER_BOX} peças. Compre outra para as demais.`);
  const sender = senderFrom(user.name, user.email, (await one<{ profile: unknown }>("SELECT profile FROM users WHERE id=$1", [user.id]))?.profile);
  if (!sender) throw new Error("Complete nome e sobrenome, telefone e endereço em Meus dados para comprar a etiqueta.");
  progress.stage = "frete";
  const option = (await quoteShipping(sender.postal_code, pieces.length, "entrada")).find((o) => o.id === service);
  if (!option) throw new Error("Escolha uma forma de envio.");
  // O pagamento é para a D Novo e não depende do saldo do SuperFrete. Só o cadastro incompleto impede, porque nenhuma etiqueta sairia.
  progress.stage = "conta_superfrete";
  if ((await labelAccount()).status !== "pronta") {
    throw new Error(user.role === "cliente" ? UNAVAILABLE : "A conta SuperFrete da D Novo não está pronta para emitir etiquetas. Confira o cadastro no painel do SuperFrete.");
  }
  progress.stage = "registro";
  const label = await (await database()).transaction(async (tx) => {
    await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user.id], tx);
    if (!(await shippable(tx, user.id, pieces))) throw new Error("Selecione peças próprias com propostas aceitas.");
    if ((await ownerLabels(user.id, tx)).some((l) => isLive(l) && overlaps(l, pieces))) throw new Error("Já existe uma etiqueta para uma destas peças.");
    const created = await one<InboundLabel>(`INSERT INTO inbound_labels(owner_id,pieces,service,service_name,company,price,sender,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,now()+make_interval(mins=>$8)) RETURNING *`,
      [user.id, JSON.stringify(pieces), option.id, option.name, option.company, option.priceCents, JSON.stringify(sender), PAYMENT_MINUTES], tx);
    await audit(tx, user.id, "inbound_label", created.id, "created", { price: option.priceCents, service: option.name });
    return created;
  });
  if (!isMercadoPagoConfigured()) return null;
  progress.stage = "mercado_pago";
  try {
    const { checkoutUrl } = await createCheckoutPreference({
      orderId: label.id, buyerEmail: user.email, itemNames: [`Frete ${option.name} até o D Novo`], externalAmountCents: label.price,
      expiresAt: new Date(label.expires_at).toISOString(), title: "Etiqueta de envio D Novo", returnPath: "/envios",
    });
    await rows("UPDATE inbound_labels SET checkout_url=$2 WHERE id=$1", [label.id, checkoutUrl]);
    return checkoutUrl;
  } catch (error) {
    await rows("UPDATE inbound_labels SET status='cancelled' WHERE id=$1 AND status='pending'", [label.id]);
    throw error;
  }
}

export async function cancelLabel(user: User, id: string) {
  const done = await one("UPDATE inbound_labels SET status='cancelled' WHERE id=$1 AND owner_id=$2 AND status='pending' RETURNING id", [id, user.id]);
  if (!done) throw new Error("Esta etiqueta não pode mais ser cancelada.");
}

/** Registra o pagamento e compra a etiqueta. Devolve false se o id não é de uma etiqueta (é de um pedido da loja). */
export async function confirmLabelPayment(id: string, paymentId: string, amountCents: number, provider: "mercadopago" | "sandbox"): Promise<boolean> {
  if (provider === "sandbox" && process.env.DNOVO_PAYMENT_SANDBOX !== "1") throw new Error("Sandbox desabilitado.");
  const known = await one<InboundLabel>("SELECT * FROM inbound_labels WHERE id=$1", [id]);
  if (!known) return false;
  const outcome = await (await database()).transaction(async (tx) => {
    await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE", [known.owner_id], tx);
    const label = (await one<InboundLabel>("SELECT * FROM inbound_labels WHERE id=$1 FOR UPDATE", [id], tx))!;
    if (label.payment_id === paymentId) return label.status;
    if (label.price !== amountCents) throw new Error("Pagamento não corresponde à etiqueta.");
    if (label.payment_id) {
      const event = `payment.duplicate:${paymentId}`;
      if (await one("SELECT 1 FROM audit WHERE entity_id=$1 AND action=$2", [id, event], tx)) return label.status;
      await audit(tx, null, "inbound_label", id, event, { amountCents });
      return "refund_due" as const;
    }
    const pieces = labelPieces(label);
    // Pagamento que chegou depois do prazo ou do cancelamento ainda vale, se as peças continuam sem outra etiqueta.
    const usable = (await shippable(tx, label.owner_id, pieces)) && !(await ownerLabels(label.owner_id, tx)).some((l) => l.id !== id && isLive(l) && overlaps(l, pieces));
    const status = usable ? "paid" : "refund_due";
    await rows("UPDATE inbound_labels SET status=$2,payment_id=$3 WHERE id=$1", [id, status, paymentId], tx);
    await audit(tx, null, "inbound_label", id, "payment." + provider, { paymentId, amountCents, status });
    return status;
  });
  if (outcome === "refund_due" && known.payment_id !== paymentId) {
    void sendMail({ to: "site@dnovo.com.br", subject: "Reembolsar etiqueta de envio", text: `O pagamento ${paymentId} de uma etiqueta de envio não pôde ser usado (duplicado, ou as peças já tinham outra etiqueta ou já foram enviadas). Faça o reembolso no Mercado Pago. Etiqueta: ${id}.` });
  }
  if (outcome === "paid") {
    try { await issueLabel(id); } catch { /* fica paga; a vendedora pode tentar de novo em Meus envios */ }
  }
  return true;
}

type SuperfreteOrder = { status?: string; tracking?: string | null };
const orderInfo = (id: string) => superfrete<SuperfreteOrder>("/order/info/" + encodeURIComponent(id));
const isBought = (order: SuperfreteOrder) => ["released", "posted", "delivered"].includes(order.status ?? "");

/**
 * Compra no SuperFrete a etiqueta de `sender` até o D Novo. O número é salvo antes do pagamento da etiqueta:
 * repetir com o mesmo `superfreteId` não compra duas vezes.
 */
export async function purchaseLabel(input: {
  superfreteId: string | null; sender: Sender; service: string; tag: string;
  products: () => Promise<{ name: string; value: number }[]>; save: (superfreteId: string) => Promise<unknown>;
}) {
  let superfreteId = input.superfreteId;
  let order: SuperfreteOrder | null = superfreteId ? await orderInfo(superfreteId) : null;
  if (order?.status === "canceled") { superfreteId = null; order = null; }
  if (!superfreteId) {
    const { destination, status } = await labelAccount();
    if (!destination) throw new Error("Conta SuperFrete: " + status);
    const created = await superfrete<{ id?: string }>("/cart", {
      from: input.sender, to: destination, service: Number(input.service),
      volumes: { ...STANDARD_BOX },
      products: (await input.products()).map((i) => ({ name: i.name.slice(0, 100), quantity: 1, unitary_value: Number(i.value) / 100 })),
      options: { insurance_value: 0, use_insurance_value: false, own_hand: false, receipt: false, tags: [{ tag: input.tag }] },
      platform: "D Novo",
    });
    if (!created.id) throw new Error("SuperFrete não devolveu o número da etiqueta.");
    superfreteId = created.id;
    await input.save(superfreteId);
  }
  if (order && isBought(order)) return;
  try { await superfrete("/checkout", { orders: [superfreteId] }); }
  catch (error) {
    // A compra pode ter sido concluída mesmo com erro ou demora na resposta.
    if (!isBought(await orderInfo(superfreteId))) throw error;
  }
}
/** Código de rastreio da etiqueta; sai pouco depois da compra. */
export const labelTracking = async (superfreteId: string) => (await orderInfo(superfreteId)).tracking?.trim().slice(0, 70) || null;

/** Compra a etiqueta já paga pela vendedora. Só uma execução por vez; repetir não compra duas vezes. */
export async function issueLabel(id: string) {
  const label = await one<InboundLabel>(`UPDATE inbound_labels SET status='issuing',issuing_at=now()
    WHERE id=$1 AND (status='paid' OR (status='issuing' AND issuing_at<now()-make_interval(mins=>3))) RETURNING *`, [id]);
  if (!label) return;
  try {
    const pieces = labelPieces(label);
    await purchaseLabel({
      superfreteId: label.superfrete_id, sender: parse<Sender>(label.sender), service: label.service, tag: label.id,
      products: async () => {
        const items = await rows<{ id: string; name: string; value: number }>(`SELECT s.id,s.name,
          COALESCE((SELECT p.resale FROM proposals p WHERE p.submission_id=s.id ORDER BY p.version DESC LIMIT 1),100) value FROM submissions s WHERE s.owner_id=$1`, [label.owner_id]);
        return items.filter((i) => pieces.includes(i.id));
      },
      save: (superfreteId) => rows("UPDATE inbound_labels SET superfrete_id=$2 WHERE id=$1", [id, superfreteId]),
    });
    await rows("UPDATE inbound_labels SET status='issued',error=NULL WHERE id=$1", [id]);
    if (label.error) await notifyReady(label);
  } catch (error) {
    const detail = error instanceof Error ? error.message + ("detail" in error && error.detail ? ` (${error.detail})` : "") : "erro desconhecido";
    console.error("[dnovo:etiqueta] Falha ao emitir.", id, detail);
    await rows("UPDATE inbound_labels SET status='paid',error=$2 WHERE id=$1 AND status='issuing'", [id, detail.slice(0, 500)]);
    if (!label.error) void sendMail({ to: "site@dnovo.com.br", subject: "Etiqueta paga e ainda não emitida", text: `A vendedora pagou o frete, mas o SuperFrete não emitiu a etiqueta ${id}. Motivo: ${detail}. Se for saldo, recarregue a carteira do SuperFrete: a etiqueta sai sozinha em até 5 minutos, sem cobrar a vendedora de novo.` });
    throw new Error("O pagamento está confirmado, mas a etiqueta ainda não saiu. Avisaremos por e-mail quando estiver pronta. Você não paga de novo.");
  }
}

/** Avisa a vendedora quando a etiqueta demorou e enfim saiu. */
async function notifyReady(label: InboundLabel) {
  const owner = await one<{ email: string; name: string }>("SELECT email,name FROM users WHERE id=$1", [label.owner_id]);
  if (owner) void sendMail({ to: owner.email, subject: "Sua etiqueta de envio está pronta — D Novo", text: `Olá, ${owner.name}! Sua etiqueta de envio está pronta. Entre em Meus envios para imprimir: ${(process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "")}/envios` });
}

/** Emite as etiquetas pagas que esperavam saldo, da mais antiga para a mais nova, enquanto a carteira cobrir. */
export async function issueWaitingLabels() {
  const waiting = await rows<Pick<InboundLabel, "id" | "price">>("SELECT id,price FROM inbound_labels WHERE status='paid' OR (status='issuing' AND issuing_at<now()-make_interval(mins=>3)) ORDER BY created_at");
  if (!waiting.length) return 0;
  let left = (await labelAccount()).balanceCents ?? Infinity;
  let issued = 0;
  for (const { id, price } of waiting) {
    if (Number(price) > left) continue;
    try { await issueLabel(id); left -= Number(price); issued++; } catch { /* segue na fila */ }
  }
  return issued;
}

/** O rastreio sai pouco depois da compra; busca quando ainda não temos. */
async function trackingOf(label: InboundLabel) {
  if (label.tracking || !label.superfrete_id || label.status !== "issued") return label.tracking;
  const tracking = await labelTracking(label.superfrete_id);
  if (!tracking) return null;
  await rows("UPDATE inbound_labels SET tracking=$2 WHERE id=$1", [label.id, tracking]);
  return tracking;
}

/** Etiquetas da vendedora para a página Meus envios (sem as canceladas e as vencidas). */
export async function listLabels(owner: string) {
  const labels = (await ownerLabels(owner)).filter((l) => isLive(l) || l.status === "refund_due");
  return Promise.all(labels.map(async (l) => ({ ...l, tracking: await trackingOf(l).catch(() => l.tracking) })));
}

export async function printUrl(label: { superfrete_id: string | null }) {
  if (!label.superfrete_id) throw new Error("Etiqueta ainda não emitida.");
  const { url } = await superfrete<{ url?: string }>("/tag/print", { orders: [label.superfrete_id] });
  if (!url || new URL(url).protocol !== "https:") throw new Error("O SuperFrete não devolveu a etiqueta.");
  return url;
}

/** "Já postei": registra o envio das peças com o rastreio da etiqueta. */
export async function dispatchLabel(user: User, id: string) {
  const label = await one<InboundLabel>("SELECT * FROM inbound_labels WHERE id=$1 AND owner_id=$2", [id, user.id]);
  if (label?.status !== "issued") throw new Error("Etiqueta indisponível.");
  const tracking = await trackingOf(label);
  if (!tracking) throw new Error("O código de rastreamento ainda não saiu. Tente de novo em alguns minutos.");
  await dispatchBatch(user, labelPieces(label), tracking, label.company || label.service_name);
  await rows("UPDATE inbound_labels SET status='dispatched' WHERE id=$1", [id]);
}
