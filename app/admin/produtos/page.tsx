import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { brl, categories } from "../../../domain/rules";
import { Empty, PageTitle, PieceImage, Status, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Produtos", robots: { index: false, follow: false } };

type Row = { id: string; sku: string; name: string; brand: string; category: string; item: string; gender: string; age_group: string; size: string; price: number; status: string; mode: string; image: string | null };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const query = await searchParams;
  const term = (query.q ?? "").trim();
  const category = categories.find((c) => c === query.categoria) ?? "";
  const status = ["available", "reserved", "sold", "withdrawn"].find((s) => s === query.status) ?? "";
  const items = await rows<Row>(
    `SELECT id,sku,name,brand,category,item,gender,age_group,size,price,status,mode,image FROM products
     WHERE ($1='' OR name ILIKE '%'||$1||'%' OR brand ILIKE '%'||$1||'%' OR sku ILIKE '%'||$1||'%' OR item ILIKE '%'||$1||'%')
       AND ($2='' OR category=$2) AND ($3='' OR status=$3)
     ORDER BY published_at DESC LIMIT 200`,
    [term, category, status],
  );
  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="SUPER ADMIN" title="Produtos">
        <p>Edite qualquer peça do catálogo: dados, categoria, estado, descrição, preço e destaque.</p>
      </PageTitle>
      <form className="panel fields" method="get">
        <label>Buscar<input name="q" defaultValue={term} placeholder="Nome, marca ou SKU" /></label>
        <label>Categoria<select name="categoria" defaultValue={category}><option value="">Todas</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Situação<select name="status" defaultValue={status}><option value="">Todas</option><option value="available">Disponível</option><option value="reserved">Reservada</option><option value="sold">Vendida</option><option value="withdrawn">Retirada</option></select></label>
        <button className="button">Filtrar</button>
      </form>
      {items.length === 0 ? (
        <Empty>Nenhuma peça encontrada.</Empty>
      ) : (
        <section className="panel">
          <p className="muted">{items.length} {items.length === 1 ? "peça" : "peças"}{items.length === 200 ? " (mostrando as 200 mais recentes)" : ""}</p>
          {items.map((p) => (
            <div className="row" key={p.id}>
              <div className="thumb"><PieceImage src={p.image} name={p.name} /></div>
              <div className="grow">
                <Link href={"/admin/produtos/" + p.id}>{p.name}</Link>
                <br />
                <small>{p.brand} · {p.category}{p.item ? " / " + p.item : ""} · {[p.gender, p.age_group].filter(Boolean).join(" ") || "sem gênero/faixa"} · {p.size} · {p.sku} · {p.mode === "consigned" ? "Consignada" : "Estoque próprio"}</small>
              </div>
              <Status value={p.status} />
              <strong>{brl(p.price)}</strong>
              <Link className="button" href={"/admin/produtos/" + p.id}>Editar</Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
