import { Droplet, Leaf, Lightbulb, Trash2 } from "lucide-react";
import type { Impact } from "../domain/impact";

/** Arredonda para não sugerir precisão que a estimativa não tem. */
export const rounded = (value: number) => new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: value < 10 ? 1 : 2 }).format(value);

export function PlanetImpact({ impact }: { impact: Impact }) {
  const figures = [
    { icon: Leaf, value: `${rounded(impact.co2)} kg`, label: "de emissões de CO₂" },
    { icon: Lightbulb, value: `${rounded(impact.energy)} kWh`, label: "de energia" },
    { icon: Droplet, value: `${rounded(impact.water)} litros`, label: "de água" },
    { icon: Trash2, value: `${rounded(impact.waste)} kg`, label: "de resíduos" },
  ];
  return (
    <section className="planet-impact" aria-labelledby="planet-impact-title">
      <h2 id="planet-impact-title">Sua compra ajuda o planeta</h2>
      <p>Ao escolher esta peça em vez de uma nova, você evita cerca de:</p>
      <ul>
        {figures.map(({ icon: Icon, value, label }) => (
          <li key={label}>
            <span className="planet-icon"><Icon size={20} aria-hidden="true" /></span>
            <span><strong>{value}</strong> {label}</span>
          </li>
        ))}
      </ul>
      <details>
        <summary>Como calculamos</summary>
        <p>
          É uma estimativa pelo peso médio deste tipo de peça, considerando só a fabricação de uma nova. CO₂ e água:{" "}
          <a href="https://www.eea.europa.eu/publications/textiles-and-the-environment-the" target="_blank" rel="noreferrer">Agência Europeia do Ambiente</a>.
          Energia: <a href="https://www.cam.ac.uk/research/news/well-dressed" target="_blank" rel="noreferrer">Universidade de Cambridge</a>.
          Resíduos: o peso da peça que continua em uso.
        </p>
      </details>
    </section>
  );
}
