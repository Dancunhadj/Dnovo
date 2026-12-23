import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { listCommissions, pendingCommissions } from "../../../lib/commissions";
import { brl } from "../../../domain/rules";
import { commissionPaidAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comissões", robots: { index: false, follow: false } };

const tabs = [["pending", "A pagar"], ["paid", "Pagas"], ["all", "Todas"]] as const;

export default async function AdminCommissions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "finance")) notFound();
  const query = await searchParams;
  const status = tabs.find(([key]) => key === query.status)?.[0] ?? "pending";
  const [notices, pending] = await Promise.all([listCommissions(status), pendingCommissions()]);
  const date = (v: string) => new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="FINANCEIRO" title="Comissões"><p>Cada venda e cada negociação finalizada gera uma notificação de pagamento de comissão. Marque como paga depois de acertar.</p></PageTitle>
      <Notice query={query} />
      <div className="metrics"><div className="panel">Comissões a pagar<strong>{pending.count}</strong></div><div className="panel">Total pendente<strong>{brl(pending.total)}</strong></div></div>
      <nav className="inline commission-tabs" aria-label="Filtro">{tabs.map(([key, label]) => <Link key={key} className={"button" + (key === status ? " primary" : "")} href={"/admin/comissoes?status=" + key}>{label}</Link>)}</nav>
      {notices.length ? notices.map((n) => (
        <article className={"panel commission-notice" + (n.status === "pending" ? " is-pending" : "")} key={n.id}>
          <div className="grow">
            <p className="muted">{n.kind === "sale" ? "Venda" : "Negociação"} · {date(n.created_at)}</p>
            <h3>{n.title}</h3>
            <p>{n.detail}</p>
            <p>Valor {n.kind === "sale" ? "da venda" : "base"}: {brl(n.base_amount)}{n.payee_name ? ` · Responsável: ${n.payee_name}` : ""}</p>
          </div>
          <div className="commission-amount">
            <span className="muted">Comissão</span><strong>{brl(n.commission)}</strong>
            {n.status === "pending" ? (
              <form action={commissionPaidAction}><input type="hidden" name="id" value={n.id} /><SubmitButton>Marcar como paga</SubmitButton></form>
            ) : <span className="muted">Paga em {n.paid_at ? date(n.paid_at) : "-"}{n.paid_by_name ? ` por ${n.paid_by_name}` : ""}</span>}
          </div>
        </article>
      )) : <Empty>{status === "pending" ? "Nenhuma comissão a pagar." : "Nenhuma notificação."}</Empty>}
    </div>
  );
}
