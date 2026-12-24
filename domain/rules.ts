export const categories = ["Roupas", "Bolsas", "Calçados", "Acessórios"] as const;
export const genders = ["Feminino", "Masculino", "Unissex"] as const;
export const ageGroups = ["Adulto", "Infantil"] as const;
/** Itens (subgrupos) de cada categoria. "Outros" garante que nenhuma peça fique sem lugar. */
export const catalogItems: Record<(typeof categories)[number], readonly string[]> = {
  Roupas: ["Vestidos","Blusas e camisas","Camisetas e polos","Tricôs e malhas","Calças","Jeans","Saias","Shorts e bermudas","Macacões","Blazers e alfaiataria","Casacos e jaquetas","Moletons","Moda praia","Ternos","Conjuntos","Outros"],
  Bolsas: ["Bolsa de ombro","Tote / shopper","Transversal (crossbody)","Clutch / festa","Bolsa de mão (top handle)","Mochilas","Pochetes","Bolsas de viagem","Carteiras e porta-cartões","Nécessaires","Outros"],
  Calçados: ["Tênis","Scarpins","Sandálias","Rasteiras e chinelos","Mules e tamancos","Sapatilhas","Mocassins e loafers","Oxford e sapatos sociais","Botas e coturnos","Espadrilles","Outros"],
  Acessórios: ["Óculos de sol","Relógios","Joias e bijuterias","Cintos","Lenços e echarpes","Chapéus e bonés","Gravatas","Chaveiros e charms de bolsa","Luvas","Acessórios de cabelo","Outros"],
};
export function isCatalogItem(category: string, item: string) {
  return (catalogItems as Record<string, readonly string[]>)[category]?.includes(item) ?? false;
}
/** Origem escolhida pela equipe no cadastro. A primeira é do próprio brechó: vai direto para a loja, sem comissão. */
export const pieceOrigins = ["Do brechó (sem comissão)", "Minha (passa por avaliação)"] as const;
export const conditions = ["Novo com etiqueta","Novo sem etiqueta","Excelente","Muito bom","Bom"] as const;
export const options = {
  direct_cash: "OPÇÃO A — Compra direta em dinheiro",
  direct_credit: "OPÇÃO B — Compra direta em DNovoCoin",
  consign_cash: "OPÇÃO C — Consignação em dinheiro",
  consign_credit: "OPÇÃO D — Consignação em DNovoCoin",
};
export type Option = keyof typeof options;
export const statusNames: Record<string,string> = {
  SUBMITTED:"Em avaliação", PROPOSAL_SENT:"Proposta disponível", PROPOSAL_ACCEPTED:"Aguardando envio",
  IN_TRANSIT:"Em trânsito", RECEIVED:"Aguardando inspeção", REVISION_REQUIRED:"Divergência na inspeção",
  REVISION_SENT:"Proposta revisada", CONFIRMED:"Em preparação", PUBLISHED:"Publicada",
  BLOCKED:"Bloqueada", RETURN_PENDING:"Devolução pendente", RETURNED:"Devolvida",
  pending:"Aguardando pagamento", paid:"Pago", shipped:"Enviado", delivered:"Entregue", cancelled:"Cancelado", return_requested:"Devolução solicitada", refunded:"Reembolsado",
  requested:"Solicitação registrada", in_transit:"Em trânsito", inspected:"Conferência registrada", reversed:"Estornado", credited:"Creditado em DNovoCoin", refused:"Devolução não aceita",
  available:"Disponível", reserved:"Reservada", sold:"Vendida", withdrawn:"Retirada", deleted:"Excluída",
  approved:"Aprovado", rejected:"Rejeitado", divergence:"Revisar proposta", blocked:"Bloqueada",
  submitted:"Cadastro realizado", propose:"Proposta emitida", proposed:"Proposta emitida", accepted:"Proposta aceita",
  respond:"Resposta registrada", declined:"Proposta recusada", dispatch:"Envio registrado", receive:"Recebimento confirmado",
  inspect:"Inspeção registrada", publish:"Peça publicada", published:"Peça publicada", withdraw:"Retirada solicitada", return:"Devolução registrada",
};
export const transitions: Record<string, readonly string[]> = {
  SUBMITTED:["PROPOSAL_SENT"], PROPOSAL_SENT:["PROPOSAL_SENT","PROPOSAL_ACCEPTED","RETURNED"],
  PROPOSAL_ACCEPTED:["IN_TRANSIT"], IN_TRANSIT:["RECEIVED"],
  RECEIVED:["CONFIRMED","REVISION_REQUIRED","RETURN_PENDING","BLOCKED"], REVISION_REQUIRED:["REVISION_SENT"],
  REVISION_SENT:["REVISION_SENT","CONFIRMED","RETURN_PENDING"], CONFIRMED:["PUBLISHED"], PUBLISHED:["RETURN_PENDING"], RETURN_PENDING:["RETURNED"],
};
export function validateTransition(from: string, to: string) {
  if (!transitions[from]?.includes(to)) throw new Error("A peça não está na etapa exigida.");
}
export function share(cents: number, bps: number) {
  return Math.floor((cents * bps + 5000) / 10000);
}
export const DEFAULT_FLOOR_BPS = 7000;
export const DEFAULT_DIRECT_BPS = 2500;
export const DEFAULT_COIN_RATE_CENTS = 100;
export const DEFAULT_COIN_DISCOUNT_BPS = 1000;
export function calculateProposalValues(
  resaleCents: number,
  floorBps = DEFAULT_FLOOR_BPS,
  directBps = DEFAULT_DIRECT_BPS,
) {
  if (!Number.isFinite(resaleCents) || resaleCents <= 0) {
    return { floorCents: 0, directCents: 0 };
  }
  const normalized = Math.round(resaleCents);
  return {
    floorCents: share(normalized, floorBps),
    directCents: share(normalized, directBps),
  };
}
export function calculateCoinPriceCents(priceCents: number, coinDiscountBps = DEFAULT_COIN_DISCOUNT_BPS): number {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return 0;
  const normalized = Math.round(priceCents);
  const clampedBps = Math.min(10000, Math.max(0, Math.round(coinDiscountBps)));
  return Math.max(0, normalized - share(normalized, clampedBps));
}
export function centsToCoins(cents: number, coinRateCents = DEFAULT_COIN_RATE_CENTS): number {
  if (!Number.isFinite(cents) || cents <= 0 || !Number.isFinite(coinRateCents) || coinRateCents <= 0) return 0;
  return Math.round((cents / coinRateCents) * 100) / 100;
}
export function calculatePieceCoins(
  priceCents: number,
  coinRateCents = DEFAULT_COIN_RATE_CENTS,
  coinDiscountBps = DEFAULT_COIN_DISCOUNT_BPS,
): number {
  return centsToCoins(calculateCoinPriceCents(priceCents, coinDiscountBps), coinRateCents);
}
export function formatCoins(coins: number): string {
  const safe = Number.isFinite(coins) && coins > 0 ? coins : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 1e-6;
  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(isWhole ? Math.round(safe) : safe);
  return `${formatted} DNovoCoin`;
}
export function dnovoCoinFromPrice(
  priceCents: number,
  config?: { coinRateCents?: number; coinDiscountBps?: number },
): string {
  return formatCoins(
    calculatePieceCoins(
      priceCents,
      config?.coinRateCents ?? DEFAULT_COIN_RATE_CENTS,
      config?.coinDiscountBps ?? DEFAULT_COIN_DISCOUNT_BPS,
    ),
  );
}
export function calculateOrderCashback(
  items: ReadonlyArray<{ price: number; cashback_bps?: number | null; cashback_min_amount?: number | null }>,
  orderSubtotalCents: number,
): number {
  if (!Number.isFinite(orderSubtotalCents) || orderSubtotalCents <= 0) return 0;
  let total = 0;
  for (const item of items) {
    if (
      item.cashback_bps &&
      item.cashback_bps > 0 &&
      item.cashback_min_amount &&
      item.cashback_min_amount > 0 &&
      orderSubtotalCents >= item.cashback_min_amount
    ) {
      total += share(item.price, item.cashback_bps);
    }
  }
  return total;
}
export const depreciationBrackets = [
  "0 a 30 dias",
  "31 a 60 dias",
  "61 a 90 dias",
  "91 a 120 dias",
  "121 a 180 dias",
  "Acima de 180 dias",
] as const;

export function describeDepreciationCurve(curve: number[], resaleCents?: number, floorCents?: number) {
  return depreciationBrackets.map((period, index) => {
    const bps = curve[index] ?? curve[curve.length - 1] ?? 0;
    const priceCents =
      typeof resaleCents === "number"
        ? Math.max(floorCents ?? 0, resaleCents - share(resaleCents, bps))
        : undefined;
    return {
      period,
      discountPercent: bps / 100,
      priceCents,
    };
  });
}
export function calculatePrice(initial: number, floor: number, days: number, curve: number[]) {
  const index = [30,60,90,120,180].findIndex((limit) => days <= limit);
  return Math.max(floor, initial - share(initial, curve[index < 0 ? 5 : index]));
}
/** Preço inicial que faz a curva de desconto resultar exatamente em `price` hoje, para um preço manual não ser desfeito pela reprecificação. */
export function initialPriceFor(price: number, days: number, curve: number[]) {
  const index = [30,60,90,120,180].findIndex((limit) => days <= limit);
  const bps = curve[index < 0 ? 5 : index] ?? 0;
  if (bps >= 10000) return price;
  let initial = Math.max(price, Math.floor(price * 10000 / (10000 - bps)));
  while (initial - share(initial, bps) < price) initial++;
  return initial;
}
export function splitCredits(subtotal: number, balances: Record<string,number>, promotionalLimit: number) {
  const promo = Math.min(Math.max(0, balances.promo ?? 0), Math.floor(subtotal * promotionalLimit / 10000));
  const principal = Math.min(Math.max(0, balances.principal ?? 0), subtotal-promo);
  const financial = Math.min(Math.max(0, balances.financial ?? 0), subtotal-promo-principal);
  return { promo, principal, financial };
}
/** Quanto se economiza em relação ao preço de uma peça nova. Zero quando a equipe não informou o valor no varejo. */
export function retailSaving(item: { price: number; retail_price?: number | null }) {
  return Math.max(0, (item.retail_price ?? 0) - item.price);
}
export const brl = (value: number) => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value/100);
export const date = (value: string | Date) => new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(value));
