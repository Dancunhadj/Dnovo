import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { one, rows } from "../../../lib/db";
import { brl } from "../../../domain/rules";
import { Empty, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financeiro", robots: { index: false, follow: false } };

const SOLD = "('paid','shipped','delivered')";

export default async function AdminFinance() {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "finance")) notFound();

  const [sales, payouts, withdrawals, recent] = await Promise.all([
    one<{ month: number; month_count: number; total: number; total_count: number }>(`SELECT
      coalesce(sum(subtotal) FILTER(WHERE created_at>=now()-interval '30 days'),0)::bigint::float8 AS month,
      count(*) FILTER(WHERE created_at>=now()-interval '30 days')::int month_count,
      coalesce(sum(subtotal),0)::bigint::float8 AS total, count(*)::int total_count
      FROM orders WHERE status IN ${SOLD}`),
    one<{ pending: number; available: number; blocked: number }>(`SELECT
      coalesce(sum(amount) FILTER(WHERE status='pending'),0)::bigint::float8 pending,
      coalesce(sum(amount) FILTER(WHERE status='available'),0)::bigint::float8 available,
      coalesce(sum(amount) FILTER(WHERE status='blocked'),0)::bigint::float8 blocked FROM payouts`),
    one<{ open_count: number; open_amount: number; paid_amount: number }>(`SELECT
      count(*) FILTER(WHERE status IN ('requested','validating','approved','processing'))::int open_count,
      coalesce(sum(amount) FILTER(WHERE status IN ('requested','validating','approved','processing')),0)::bigint::float8 open_amount,
      coalesce(sum(amount) FILTER(WHERE status='paid'),0)::bigint::float8 paid_amount FROM withdrawals`),
    rows<{ id: string; subtotal: number; status: string; created_at: string }>(
      `SELECT id,subtotal,status,created_at FROM orders WHERE status IN ${SOLD} ORDER BY created_at DESC LIMIT 10`,
    ),
  ]);

  const cards: [string, string, string][] = [
    ["Vendas nos últimos 30 dias", brl(sales.month), `${sales.month_count} ${sales.month_count === 1 ? "pedido" : "pedidos"}`],
    ["Vendas no total", brl(sales.total), `${sales.total_count} ${sales.total_count === 1 ? "pedido" : "pedidos"}`],
    ["Repasses a liberar", brl(payouts.pending), `Disponíveis: ${brl(payouts.available)}`],
    ["Saques em aberto", brl(withdrawals.open_amount), `${withdrawals.open_count} ${withdrawals.open_count === 1 ? "solicitação" : "solicitações"}`],
    ["Saques pagos", brl(withdrawals.paid_amount), "Total histórico"],
    ["Repasses bloqueados", brl(payouts.blocked), "Por devolução ou disputa"],
  ];

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Financeiro">
        <p>Resumo de vendas, repasses aos proprietários e saques solicitados.</p>
      </PageTitle>
      <div className="finance-grid">
        {cards.map(([label, value, note]) => (
          <div className="panel finance-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small className="muted">{note}</small>
          </div>
        ))}
      </div>
      <div className="inline finance-actions">
        <Link className="button primary" href="/admin/saques">Gerenciar saques</Link>
        <Link className="button" href="/admin#pedidos">Ver pedidos e repasses</Link>
      </div>
      <section className="panel">
        <h3>Vendas recentes</h3>
        {recent.length ? (
          recent.map((o) => (
            <div className="row" key={o.id}>
              <Link href={"/pedidos/" + o.id}>
                #{o.id.slice(0, 8)} · {new Date(o.created_at).toLocaleDateString("pt-BR")} · {brl(o.subtotal)}
              </Link>
            </div>
          ))
        ) : (
          <Empty>Nenhuma venda registrada ainda.</Empty>
        )}
      </section>
    </div>
  );
}
