export const categories = ["Roupas", "Bolsas", "Calçados", "Acessórios"] as const;
export const conditions = ["Novo com etiqueta","Novo sem etiqueta","Excelente","Muito bom","Bom"] as const;
export const options = {
  direct_cash: "OPÇÃO A — Compra direta em dinheiro",
  direct_credit: "OPÇÃO B — Compra direta em crédito",
  consign_cash: "OPÇÃO C — Consignação em dinheiro",
  consign_credit: "OPÇÃO D — Consignação em crédito",
};
export type Option = keyof typeof options;
export const statusNames: Record<string,string> = {
  SUBMITTED:"Em avaliação", PROPOSAL_SENT:"Proposta disponível", PROPOSAL_ACCEPTED:"Aguardando envio",
  IN_TRANSIT:"Em trânsito", RECEIVED:"Aguardando inspeção", REVISION_REQUIRED:"Divergência na inspeção",
  REVISION_SENT:"Proposta revisada", CONFIRMED:"Em preparação", PUBLISHED:"Publicada",
  BLOCKED:"Bloqueada", RETURN_PENDING:"Devolução pendente", RETURNED:"Devolvida",
  pending:"Aguardando pagamento", paid:"Pago", shipped:"Enviado", delivered:"Entregue", cancelled:"Cancelado", return_requested:"Devolução solicitada", refunded:"Reembolsado",
  requested:"Solicitação registrada", in_transit:"Em trânsito", inspected:"Conferência registrada", reversed:"Estornado",
  available:"Disponível", reserved:"Reservada", sold:"Vendida", withdrawn:"Retirada",
  approved:"Aprovado", rejected:"Rejeitado", divergence:"Revisar proposta", blocked:"Bloqueada",
  submitted:"Cadastro realizado", proposed:"Proposta emitida", accepted:"Proposta aceita",
  declined:"Proposta recusada", dispatch:"Envio registrado", receive:"Recebimento confirmado",
  inspect:"Inspeção registrada", published:"Peça publicada",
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
export function calculatePrice(initial: number, floor: number, days: number, curve: number[]) {
  const index = [30,60,90,120,180].findIndex((limit) => days <= limit);
  return Math.max(floor, initial - share(initial, curve[index < 0 ? 5 : index]));
}
export function splitCredits(subtotal: number, balances: Record<string,number>, promotionalLimit: number) {
  const promo = Math.min(Math.max(0, balances.promo ?? 0), Math.floor(subtotal * promotionalLimit / 10000));
  const principal = Math.min(Math.max(0, balances.principal ?? 0), subtotal-promo);
  const financial = Math.min(Math.max(0, balances.financial ?? 0), subtotal-promo-principal);
  return { promo, principal, financial };
}
export const brl = (value: number) => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value/100);
export const date = (value: string | Date) => new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(value));
