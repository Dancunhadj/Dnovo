"use client";

import { useState } from "react";
import { Droplet, Leaf, Lightbulb, Minus, Plus, Trash2 } from "lucide-react";
import { pieceImpact, type Impact } from "../../domain/impact";
import { rounded } from "../planet-impact";

/** Itens da tabela de domain/impact.ts, para bater com o número mostrado na página de cada peça. */
const pieces = [
  { label: "Vestido", category: "Roupas", item: "Vestidos" },
  { label: "Camisa ou blusa", category: "Roupas", item: "Blusas e camisas" },
  { label: "Jeans", category: "Roupas", item: "Jeans" },
  { label: "Blazer", category: "Roupas", item: "Blazers e alfaiataria" },
  { label: "Casaco", category: "Roupas", item: "Casacos e jaquetas" },
  { label: "Mocassim", category: "Calçados", item: "Mocassins e loafers" },
];
const MAX = 20;
/** Os pesos têm uma casa decimal; com menos que isso a soma pularia de quilo em quilo. */
const oneDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function ImpactCalculator() {
  const [counts, setCounts] = useState([0, 1, 1, 1, 0, 0]);
  const change = (index: number, step: number) =>
    setCounts((current) => current.map((count, i) => (i === index ? Math.min(MAX, Math.max(0, count + step)) : count)));

  const total: Impact = { co2: 0, water: 0, energy: 0, waste: 0 };
  pieces.forEach(({ category, item }, index) => {
    const impact = pieceImpact(category, item);
    if (!impact) return;
    total.co2 += impact.co2 * counts[index];
    total.water += impact.water * counts[index];
    total.energy += impact.energy * counts[index];
    total.waste += impact.waste * counts[index];
  });
  const quantity = counts.reduce((sum, count) => sum + count, 0);

  return (
    <div className="eco-calc">
      <ul className="eco-calc-pieces">
        {pieces.map(({ label }, index) => (
          <li key={label}>
            <span>{label}</span>
            <div role="group" aria-label={label}>
              <button type="button" aria-label={`Tirar ${label}`} disabled={counts[index] === 0} onClick={() => change(index, -1)}>
                <Minus size={18} aria-hidden="true" />
              </button>
              <strong>{counts[index]}</strong>
              <button type="button" aria-label={`Adicionar ${label}`} disabled={counts[index] === MAX} onClick={() => change(index, 1)}>
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="eco-calc-result" role="status">
        <p>
          {quantity === 0
            ? "Adicione uma peça para ver a conta."
            : `${quantity === 1 ? "1 peça usada" : `${quantity} peças usadas`} no lugar de novas evitam cerca de:`}
        </p>
        <p className="eco-calc-main">
          <Droplet size={26} aria-hidden="true" /> <strong>{rounded(total.water)}</strong> litros de água
        </p>
        <ul>
          <li><Leaf size={18} aria-hidden="true" /> <span><strong>{rounded(total.co2)} kg</strong> de CO₂</span></li>
          <li><Lightbulb size={18} aria-hidden="true" /> <span><strong>{rounded(total.energy)} kWh</strong> de energia</span></li>
          <li><Trash2 size={18} aria-hidden="true" /> <span><strong>{oneDecimal.format(total.waste)} kg</strong> de resíduos</span></li>
        </ul>
      </div>
    </div>
  );
}
