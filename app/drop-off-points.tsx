import { MapPin } from "lucide-react";

const maps = (query: string) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
/** Mapa oficial de pontos do SuperFrete (a API deles não informa os pontos). */
const SUPERFRETE_MAP = "https://locationsmap.pegaki.com.br/pontos/21702";

/** Onde postar: busca perto do CEP da vendedora, pela transportadora da etiqueta, e o mapa do SuperFrete. */
export function DropOffPoints({ postal, company }: { postal: string; company?: string }) {
  const cep = postal.replace(/\D/g, "").replace(/^(\d{5})(\d{3})$/, "$1-$2");
  const carriers = [["Correios", "agência dos Correios"], ["Jadlog", "ponto de postagem Jadlog"], ["Loggi", "ponto de postagem Loggi"]].filter(([name]) => !company || name === company);
  return (
    <div className="drop-off">
      <strong><MapPin size={16} aria-hidden="true" /> Onde postar perto do CEP {cep}</strong>
      <div className="inline">
        {carriers.map(([name, query]) => <a key={name} className="button" href={maps(`${query} perto de ${cep}`)} target="_blank" rel="noreferrer">{name} mais próximo</a>)}
        <a className="text-link" href={SUPERFRETE_MAP} target="_blank" rel="noreferrer">Mapa de pontos do SuperFrete</a>
      </div>
      <small className="muted">Confira no mapa se o ponto aceita a transportadora da sua etiqueta e o horário antes de sair.</small>
    </div>
  );
}
