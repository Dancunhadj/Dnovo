import { brl, date } from "../../domain/rules";
import { nextWithdrawalActions, withdrawalActions, withdrawalLabels, type Withdrawal } from "../../lib/withdrawals";
import { withdrawalTransition } from "../actions";
import { Empty } from "../ui";

export function WithdrawalList({ items, operator = false }: {
  items: Array<Withdrawal & { name?: string }>;
  operator?: boolean;
}) {
  if (!items.length) return <Empty>Nenhum saque registrado.</Empty>;

  return <div className="stack">{items.map(item => (
    <article className="panel stack" key={item.id}>
      <div className="row">
        <div><strong>{brl(item.amount)}</strong><p className="muted">{date(item.created_at)} · #{item.id.slice(0, 8)}{item.name ? " · " + item.name : ""}</p></div>
        <span className="status">{withdrawalLabels[item.status]}</span>
      </div>
      {process.env.DNOVO_PAYMENT_SANDBOX === "1" && nextWithdrawalActions(item, operator).length > 0 &&
        <form action={withdrawalTransition} className="actions">
          <input type="hidden" name="id" value={item.id} />
          {nextWithdrawalActions(item, operator).map(action => (
            <button type="submit" className="button" key={action} name="action" value={action}>{withdrawalActions[action]}</button>
          ))}
        </form>}
    </article>
  ))}</div>;
}
