import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { getCatalog } from "../../../lib/catalog";
import { PRODUCT_STATUS_SQL, releaseExpiredReservations } from "../../../lib/shop";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";
import type { TableProduct } from "./product-row";
import { ProductTable } from "./product-table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Peças anunciadas", robots: { index: false, follow: false } };

const tabs = [["all", "Todas"], ["available", "Anunciadas"], ["reserved", "Aguardando pagamento"], ["sold", "Vendidas"]] as const;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const query = await searchParams;
  const term = (query.q ?? "").trim().slice(0, 100);
  const catalog = await getCatalog();
  const categories = catalog.categories;
  const category = categories.find((c) => c === query.categoria) ?? "";
  const status = tabs.find(([s]) => s === query.status)?.[0] ?? "all";
  const demo = process.env.DNOVO_DEMO === "1";
  await releaseExpiredReservations();
  const [items, counts, unpublished] = await Promise.all([
    rows<TableProduct>(
      `SELECT p.id,p.slug,p.sku,p.name,p.brand,p.category,p.item,p.gender,p.age_group,p.size,p.color,p.material,p.condition,p.description,p.price,p.floor,p.mode,${PRODUCT_STATUS_SQL} status,p.featured,p.free_shipping,p.image,u.name owner_name,u.email owner_email
       FROM products p LEFT JOIN users u ON u.id=p.owner_id
       WHERE ($5 OR NOT p.demo) AND ($1='' OR p.name ILIKE $4 OR p.brand ILIKE $4 OR p.sku ILIKE $4 OR p.item ILIKE $4 OR u.name ILIKE $4)
         AND ($2='' OR p.category=$2) AND ($3='all' OR p.status=$3)
       ORDER BY (p.status='withdrawn'),p.published_at DESC LIMIT 500`,
      [term, category, status, "%" + term + "%", demo],
    ),
    rows<{ status: string; n: number }>("SELECT status, count(*)::int n FROM products WHERE ($1 OR NOT demo) GROUP BY status", [demo]),
    // Defeitos escritos quando o campo era só registro interno: a equipe revisa antes de mostrar no anúncio.
    rows<{ id: string; name: string }>("SELECT p.id,p.name FROM products p JOIN submissions s ON s.id=p.submission_id WHERE p.status IN ('available','reserved') AND s.details->>'flaws' IS NULL AND trim(COALESCE(s.details->>'defects',''))<>'' ORDER BY p.name"),
  ]);
  const count = (s: string) => (s === "all" ? counts.reduce((a, c) => a + c.n, 0) : counts.find((c) => c.status === s)?.n ?? 0);
  const href = (s: string) => "/admin/produtos?" + new URLSearchParams({ ...(term ? { q: term } : {}), ...(category ? { categoria: category } : {}), status: s });
  const back = href(status);
  return (
    <div className="wrap page admin-table-page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Peças anunciadas">
        <p>Edite direto na tabela e clique em Salvar alterações para gravar tudo de uma vez. Para cor, material, descrição e histórico de preço, abra a Ficha. Categorias e subcategorias ficam em <Link href="/admin/categorias" className="text-link">Categorias</Link>.</p>
      </PageTitle>
      <Notice query={query} />
      {unpublished.length > 0 && <div className="notice"><p>Defeitos escritos no cadastro que ainda não aparecem no anúncio. Abra, revise e publique: {unpublished.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link href={"/admin/produtos/" + p.id}><u>{p.name}</u></Link></span>)}.</p></div>}
      <nav className="admin-tabs" aria-label="Situação">
        {tabs.map(([s, label]) => (
          <Link key={s} href={href(s)} className={s === status ? "is-active" : undefined} aria-current={s === status ? "page" : undefined}>
            {label} <span>{count(s)}</span>
          </Link>
        ))}
      </nav>
      <form className="admin-table-filters" method="get">
        <input type="hidden" name="status" value={status} />
        <label>Buscar<input name="q" type="search" defaultValue={term} placeholder="Nome, marca, item, código ou responsável" /></label>
        <label>Categoria<select name="categoria" defaultValue={category}><option value="">Todas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <button className="button">Filtrar</button>
      </form>
      {items.length === 0 ? (
        <Empty>Nenhuma peça encontrada.</Empty>
      ) : (
        <ProductTable items={items} back={back} catalog={catalog} />
      )}
      {items.length === 500 && <p className="muted">Mostrando as 500 peças mais recentes. Use a busca para encontrar outras.</p>}
    </div>
  );
}
