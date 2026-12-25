import { Droplet, Leaf, Lightbulb, Trash2 } from "lucide-react";
import { totalImpact } from "../../domain/impact";
import { rows } from "../../lib/db";
import { hideDemoSql } from "../../lib/shop";
import { rounded } from "../planet-impact";

const oneDecimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** Soma das peças à venda, reservadas e vendidas. As retiradas e excluídas não contam. */
async function storeImpact() {
  try {
    return totalImpact(await rows<{ category: string; item: string | null; quantity: number }>(
      `SELECT p.category,p.item,count(*)::int quantity FROM products p WHERE p.status IN ('available','reserved','sold') AND ${hideDemoSql()} GROUP BY p.category,p.item`,
    ));
  } catch (error) {
    // O resto da página não depende do banco: sem a soma, só esta área some.
    console.error("[dnovo:moda-circular] Não foi possível somar o impacto das peças.", error);
    return null;
  }
}

export async function StoreImpact() {
  const total = await storeImpact();
  if (!total?.pieces) return null;
  const figures = [
    { icon: Droplet, value: `${rounded(total.water)} litros`, label: "de água" },
    { icon: Leaf, value: `${rounded(total.co2)} kg`, label: "de emissões de CO₂" },
    { icon: Lightbulb, value: `${rounded(total.energy)} kWh`, label: "de energia" },
    { icon: Trash2, value: `${total.waste < 10 ? oneDecimal.format(total.waste) : rounded(total.waste)} kg`, label: "de resíduos" },
  ];
  return (
    <section className="wrap eco-store" aria-labelledby="eco-store-title">
      <h2 id="eco-store-title">Quanto as peças da D Novo economizam para o planeta</h2>
      <p>
        {total.pieces === 1 ? "Uma peça que já existe" : `${total.pieces.toLocaleString("pt-BR")} peças que já existem`}, entre as que estão na loja e as que já foram vendidas. No lugar de novas, elas evitam cerca de:
      </p>
      <ul>
        {figures.map(({ icon: Icon, value, label }) => (
          <li key={label}>
            <span className="planet-icon"><Icon size={22} aria-hidden="true" /></span>
            <span><strong>{value}</strong> {label}</span>
          </li>
        ))}
      </ul>
      <small>Estimativa atualizada conforme o acervo muda. Bolsas, joias, óculos e relógios não entram na conta. <a href="#como-calculamos">Como calculamos</a></small>
    </section>
  );
}
