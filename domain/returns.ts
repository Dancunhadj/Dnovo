/** Regras de devolução e troca. A página /devolucoes e a área em Minhas compras usam estes mesmos números. */
export const REGRET_DAYS = 7; // CDC, art. 49: a partir do recebimento
export const EXCHANGE_DAYS = 30; // a partir da confirmação da compra
export const DEFECT_DAYS = 90; // CDC, art. 26: produto durável, a partir do recebimento
export const EXCHANGE_SHIPPING_CENTS = 3500;
export const CREDIT_BUSINESS_DAYS = 5;

export type ReturnKind = "cancel" | "regret" | "defect" | "credit";
export const returnKindNames: Record<ReturnKind, string> = {
  cancel: "Cancelamento da compra",
  regret: "Desisti da compra",
  defect: "A peça tem um defeito não informado",
  credit: "Troca por DNovoCoin",
};

const DAY = 86_400_000;
const SAO_PAULO = 3 * 3_600_000;
/** Fim do último dia do prazo, no horário de São Paulo. O dia do início não conta. */
export function deadline(from: string | Date, days: number) {
  const day = Math.floor((new Date(from).getTime() - SAO_PAULO) / DAY);
  return new Date((day + days + 1) * DAY + SAO_PAULO - 1);
}

type Purchase = { status: string; paid_at: string | Date; delivered_at?: string | Date | null };
export const exchangeUntil = (purchase: Pick<Purchase, "paid_at">) => deadline(purchase.paid_at, EXCHANGE_DAYS);

/** O que a compradora pode pedir agora. Nos 7 dias legais o dinheiro volta inteiro, então a troca com custo só aparece depois. */
export function returnKinds(purchase: Purchase, now = new Date()): ReturnKind[] {
  if (purchase.status === "paid") return ["cancel"];
  if (purchase.status === "shipped") return ["regret"];
  if (purchase.status !== "delivered" || !purchase.delivered_at) return [];
  if (now <= deadline(purchase.delivered_at, REGRET_DAYS)) return ["regret", "defect"];
  return [
    ...(now <= exchangeUntil(purchase) ? ["credit" as const] : []),
    ...(now <= deadline(purchase.delivered_at, DEFECT_DAYS) ? ["defect" as const] : []),
  ];
}

/** Maiôs, biquínis e pijamas não entram na troca por DNovoCoin. */
export function isExchangeable(piece: { name: string; item?: string | null }) {
  const text = `${piece.name} ${piece.item ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(maios?|biquinis?|pijamas?)\b/.test(text)) return false;
  return !text.includes("moda praia") || /\b(saidas?|cangas?|shorts?|bermudas?)\b/.test(text);
}

/** Quanto a compradora pagou pelas peças escolhidas: preço de cada uma, já com cupom ou desconto rateado. */
export function paidFor(order: { subtotal: number; discount?: number | null }, all: { price: number }[], chosen: { price: number }[]) {
  const sum = (list: { price: number }[]) => list.reduce((total, piece) => total + piece.price, 0);
  return Math.floor((order.subtotal - (order.discount ?? 0)) * sum(chosen) / sum(all));
}
