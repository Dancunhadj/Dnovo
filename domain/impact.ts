/**
 * Estimativa do que se evita ao escolher a peça usada em vez de uma nova: peso médio do item × consumo por quilo.
 * Só entra a fabricação (sem lavagens nem descarte), que é o que deixa de acontecer.
 *
 * Por quilo de roupa ou calçado:
 * - CO2 e água: Agência Europeia do Ambiente, "Textiles and the environment" (2022). 15 kg de têxteis por pessoa
 *   geraram 270 kg de CO2e, 83% até a loja, e 9 m³ de água doce.
 * - Energia: Universidade de Cambridge, "Well Dressed?" (2006). Camiseta de 250 g: 40 MJ em material e produção.
 */
const PER_KG = { co2: (270 * 0.83) / 15, water: 9000 / 15, energy: 40 / 0.25 / 3.6 };

/** Pesos médios em kg. Bolsas, joias, óculos e relógios ficam de fora: os dados acima não valem para eles. */
const weights: Record<string, Record<string, number>> = {
  Roupas: {
    "Vestidos": 0.4, "Blusas e camisas": 0.2, "Camisetas e polos": 0.2, "Tricôs e malhas": 0.35, "Calças": 0.4, "Jeans": 0.5, "Saias": 0.3,
    "Shorts e bermudas": 0.25, "Macacões": 0.5, "Blazers e alfaiataria": 0.6, "Casacos e jaquetas": 0.8, "Moletons": 0.5, "Moda praia": 0.1, "Ternos": 1, "Conjuntos": 0.6,
  },
  Calçados: {
    "Tênis": 0.7, "Scarpins": 0.5, "Sandálias": 0.5, "Rasteiras e chinelos": 0.3, "Mules e tamancos": 0.5, "Sapatilhas": 0.35, "Mocassins e loafers": 0.6,
    "Oxford e sapatos sociais": 0.8, "Botas e coturnos": 1.1, "Espadrilles": 0.5,
  },
  Acessórios: { "Lenços e echarpes": 0.1, "Gravatas": 0.05 },
};
/** Item sem peso próprio (ex.: "Outros" ou criado no admin). Acessórios não têm: podem não ser de tecido. */
const fallback: Record<string, number> = { Roupas: 0.3, Calçados: 0.5 };

export type Impact = { co2: number; water: number; energy: number; waste: number };

/** Kg de CO2, litros de água, kWh e kg de resíduos evitados. Null quando não há base para estimar. */
export function pieceImpact(category: string, item?: string | null): Impact | null {
  const kg = weights[category]?.[item ?? ""] ?? fallback[category];
  if (!kg) return null;
  return { co2: kg * PER_KG.co2, water: kg * PER_KG.water, energy: kg * PER_KG.energy, waste: kg };
}

/** Soma de vários tipos de peça. `pieces` conta só as que têm base para estimar. */
export function totalImpact(groups: readonly { category: string; item?: string | null; quantity: number }[]): Impact & { pieces: number } {
  const total = { pieces: 0, co2: 0, water: 0, energy: 0, waste: 0 };
  for (const { category, item, quantity } of groups) {
    const impact = pieceImpact(category, item);
    if (!impact) continue;
    total.pieces += quantity;
    total.co2 += impact.co2 * quantity;
    total.water += impact.water * quantity;
    total.energy += impact.energy * quantity;
    total.waste += impact.waste * quantity;
  }
  return total;
}
