/** Código da peça: DN + iniciais de categoria, item, gênero e faixa + tamanho + mês + número da peça no mês. Ex.: DNRVFAM1201. */
export type SkuPiece = { category: string; item?: string | null; gender?: string | null; age_group?: string | null; size: string };

const plain = (value?: string | null) => (value ?? "").normalize("NFD").replace(/[^a-z0-9]/gi, "").toUpperCase();
/** Campo não preenchido vira X, para as posições do código não mudarem. */
const initial = (value?: string | null) => plain(value)[0] ?? "X";

/** Tamanho no código: "Único" (ou vazio) vira U e textos longos ficam com 4 caracteres. */
export function skuSize(size: string) {
  const value = plain(size);
  return !value || value === "UNICO" ? "U" : value.slice(0, 4);
}

/** `month` de 1 a 12; `sequence` é o número da peça no mês, com pelo menos dois dígitos. */
export function buildSku(piece: SkuPiece, month: number, sequence: number) {
  return "DN" + initial(piece.category) + initial(piece.item) + initial(piece.gender) + initial(piece.age_group)
    + skuSize(piece.size) + String(month).padStart(2, "0") + String(sequence).padStart(2, "0");
}
