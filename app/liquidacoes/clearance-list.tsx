import { brl, share } from "../../domain/rules";
import type { Clearance } from "../../lib/clearances";
import { clearanceTransition } from "../actions";
import { Empty } from "../ui";

const labels = {
  waiting_owner: "Aguardando autorização do consignante",
  waiting_staff: "Aguardando aprovação comercial",
  applied: "Aplicada",
  declined: "Autorização recusada",
  cancelled: "Cancelada",
};

export function ClearanceList({ items, operator = false }: {
  items: Array<Clearance & { name: string; mode: string; commission_bps: number; cost?: number }>;
  operator?: boolean;
}) {
  if (!items.length) return <Empty>Nenhuma liquidação registrada.</Empty>;
  return <div className="stack">{items.map(item => (
    <article className="panel stack" key={item.id}>
      <div className="row"><h3>{item.name}</h3><span className="status">{labels[item.status]}</span></div>
      <p>{item.reason}</p>
      <p>{brl(item.prior_price)} → <strong>{brl(item.offered_price)}</strong> · {Math.round(100 * (1 - item.offered_price / item.prior_price))}% de desconto</p>
      {item.mode === "consigned" && <p>Repasse estimado de {brl(item.offered_price - share(item.offered_price, item.commission_bps))} se a peça for vendida por esse valor.</p>}
      {operator && <p>Valor estimado da loja antes de taxas e impostos de {brl(item.mode === "consigned" ? share(item.offered_price, item.commission_bps) : item.offered_price - (item.cost ?? 0))}.</p>}
      {item.status === "waiting_owner" && !operator && (
        <form className="actions" action={clearanceTransition}>
          <input type="hidden" name="id" value={item.id} />
          <p>Ao autorizar, você aceita este preço mínimo para a peça. A comissão acordada permanece a mesma.</p>
          <button className="button primary" name="action" value="consent">Autorizar preço proposto</button>{" "}
          <button className="button" name="action" value="decline">Recusar</button>
        </form>
      )}
      {operator && ["waiting_staff", "waiting_owner"].includes(item.status) && (
        <form className="actions" action={clearanceTransition}>
          <input type="hidden" name="id" value={item.id} />
          {item.status === "waiting_staff" && <button className="button primary" name="action" value="apply">Aprovar e aplicar</button>}{" "}
          <button className="button" name="action" value="cancel">Cancelar sugestão</button>
        </form>
      )}
    </article>
  ))}</div>;
}
