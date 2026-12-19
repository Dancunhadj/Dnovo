import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { getCatalog } from "../../../lib/catalog";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";
import { ProductRow, type TableProduct } from "./product-row";

export const dynamic = "force-dynamic";
export const metadata = { title: "Peças anunciadas", robots: { index: false, follow: false } };

const tabs = [["available", "Anunciadas"], ["reserved", "Reservadas"], ["sold", "Vendidas"], ["all", "Todas"]] as const;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const query = await searchParams;
  const term = (query.q ?? "").trim().slice(0, 100);
  const catalog = await getCatalog();
  const categories = catalog.categories;
  const category = categories.find((c) => c === query.categoria) ?? "";
  const status = tabs.find(([s]) => s === query.status)?.[0] ?? "available";
  const [items, counts] = await Promise.all([
    rows<TableProduct>(
      `SELECT id,slug,sku,name,brand,category,item,gender,age_group,size,color,material,condition,description,price,floor,mode,status,featured,image FROM products
       WHERE ($1='' OR name ILIKE $4 OR brand ILIKE $4 OR sku ILIKE $4 OR item ILIKE $4)
         AND ($2='' OR category=$2) AND ($3='all' OR status=$3)
       ORDER BY published_at DESC LIMIT 500`,
      [term, category, status, "%" + term + "%"],
    ),
    rows<{ status: string; n: number }>("SELECT status, count(*)::int n FROM products GROUP BY status"),
  ]);
  const count = (s: string) => (s === "all" ? counts.reduce((a, c) => a + c.n, 0) : counts.find((c) => c.status === s)?.n ?? 0);
  const href = (s: string) => "/admin/produtos?" + new URLSearchParams({ ...(term ? { q: term } : {}), ...(category ? { categoria: category } : {}), status: s });
  const back = href(status);
  return (
    <div className="wrap page admin-table-page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Peças anunciadas">
        <p>Edite direto na tabela e clique em Salvar na linha. Para cor, material, descrição e histórico de preço, abra a Ficha. Categorias e subcategorias ficam em <Link href="/admin/categorias" className="text-link">Categorias</Link>.</p>
      </PageTitle>
      <Notice query={query} />
      <nav className="admin-tabs" aria-label="Situação">
        {tabs.map(([s, label]) => (
          <Link key={s} href={href(s)} className={s === status ? "is-active" : undefined} aria-current={s === status ? "page" : undefined}>
            {label} <span>{count(s)}</span>
          </Link>
        ))}
      </nav>
      <form className="admin-table-filters" method="get">
        <input type="hidden" name="status" value={status} />
        <label>Buscar<input name="q" type="search" defaultValue={term} placeholder="Nome, marca, item ou código" /></label>
        <label>Categoria<select name="categoria" defaultValue={category}><option value="">Todas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <button className="button">Filtrar</button>
      </form>
      {items.length === 0 ? (
        <Empty>Nenhuma peça encontrada.</Empty>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th aria-label="Foto" />
                <th>Código</th><th>Nome</th><th>Marca</th><th>Categoria</th><th>Item</th><th>Gênero</th><th>Faixa</th>
                <th>Tam.</th><th>Estado</th><th>Preço (R$)</th><th>Destaque</th><th>Situação</th><th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => <ProductRow key={p.id + p.price + p.name} p={p} back={back} catalog={catalog} />)}
            </tbody>
          </table>
        </div>
      )}
      {items.length === 500 && <p className="muted">Mostrando as 500 peças mais recentes. Use a busca para encontrar outras.</p>}
    </div>
  );
}
