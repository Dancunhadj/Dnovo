import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { listSubscribers, subscriberColumns } from "../../../lib/newsletter";
import { Empty, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Newsletter", robots: { index: false, follow: false } };

export default async function AdminNewsletter({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "orders")) notFound();
  const { q = "" } = await searchParams;
  const subscribers = await listSubscribers(q);
  return (
    <div className="wrap page admin-table-page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Newsletter"><p>E-mails inscritos pelo formulário da página inicial. Quem cancela a inscrição sai desta lista.</p></PageTitle>
      <form className="admin-table-filters" method="get">
        <label>Busca<input name="q" defaultValue={q} placeholder="E-mail" /></label>
        <button className="button primary">Filtrar</button>
        <Link className="button" href={"/admin/newsletter/csv" + (q ? "?" + new URLSearchParams({ q }) : "")} prefetch={false}>Exportar CSV</Link>
      </form>
      <p className="muted">{subscribers.length} {subscribers.length === 1 ? "inscrito" : "inscritos"}</p>
      {subscribers.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr>{subscriberColumns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>{subscribers.map((s) => <tr key={s.email}>{subscriberColumns.map(([label, value]) => <td key={label}>{value(s)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <Empty>Nenhum inscrito encontrado.</Empty>}
    </div>
  );
}
