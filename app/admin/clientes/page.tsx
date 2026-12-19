import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { customerColumns, listCustomers } from "../../../lib/customers";
import { premiumBrands } from "../../../domain/customer";
import { Empty, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clientes", robots: { index: false, follow: false } };

export default async function AdminCustomers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "orders")) notFound();
  const query = await searchParams;
  const filters = { q: query.q ?? "", brand: query.marca ?? "", marketing: query.mkt === "1" };
  const customers = await listCustomers(filters);
  const csv = "/admin/clientes/csv?" + new URLSearchParams(Object.entries({ q: filters.q, marca: filters.brand, mkt: filters.marketing ? "1" : "" }).filter(([, v]) => v));
  return (
    <div className="wrap page admin-table-page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Clientes"><p>Ficha dos clientes cadastrados: contato, endereço, estilo, marcas e peças preferidas.</p></PageTitle>
      <form className="admin-table-filters" method="get">
        <label>Busca<input name="q" defaultValue={filters.q} placeholder="Nome ou e-mail" /></label>
        <label>Marca preferida<select name="marca" defaultValue={filters.brand}><option value="">Todas</option>{premiumBrands.map((b) => <option key={b}>{b}</option>)}</select></label>
        <label className="check"><input type="checkbox" name="mkt" value="1" defaultChecked={filters.marketing} /> Só quem aceita e-mail mkt</label>
        <button className="button primary">Filtrar</button>
        <Link className="button" href={csv} prefetch={false}>Exportar CSV</Link>
      </form>
      <p className="muted">{customers.length} {customers.length === 1 ? "cliente" : "clientes"}</p>
      {customers.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr>{customerColumns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>{customers.map((c) => <tr key={c.id}>{customerColumns.map(([label, value]) => <td key={label}>{value(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <Empty>Nenhum cliente encontrado.</Empty>}
    </div>
  );
}
