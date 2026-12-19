import Link from "next/link";
import { rows } from "../../lib/db";
import { brl } from "../../domain/rules";
import { PieceImage, Status } from "../ui";

type Listed = {
  id: string;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  size: string;
  price: number;
  initial_price: number;
  status: string;
  mode: string;
  submission_id: string | null;
  image: string | null;
};

const tabs = [
  ["available", "Disponíveis"],
  ["reserved", "Reservadas"],
  ["sold", "Vendidas"],
  ["todas", "Todas"],
] as const;

export async function ListedPieces({ query }: { query: Record<string, string | undefined> }) {
  const status = tabs.some(([value]) => value === query.estoque) ? query.estoque! : "available";
  const search = (query.busca ?? "").trim().slice(0, 80);
  const [items, counts] = await Promise.all([
    rows<Listed>(
      `SELECT id,slug,sku,name,brand,size,price,initial_price,status,mode,submission_id,image FROM products
       WHERE status<>'withdrawn' AND ($1='todas' OR status=$1)
       AND ($2='' OR name ILIKE '%'||$2||'%' OR brand ILIKE '%'||$2||'%' OR sku ILIKE '%'||$2||'%')
       ORDER BY published_at DESC,id LIMIT 60`,
      [status, search],
    ),
    rows<{ status: string; total: number }>("SELECT status,count(*)::int total FROM products WHERE status<>'withdrawn' GROUP BY status"),
  ]);
  const count = (value: string) =>
    value === "todas" ? counts.reduce((sum, c) => sum + c.total, 0) : (counts.find((c) => c.status === value)?.total ?? 0);
  const href = (value: string) => "/admin?estoque=" + value + (search ? "&busca=" + encodeURIComponent(search) : "") + "#anunciadas";

  return (
    <section className="panel" id="anunciadas">
      <div className="listed-head">
        <h3>Peças anunciadas</h3>
        <form className="listed-search" action="/admin#anunciadas">
          <input type="hidden" name="estoque" value={status} />
          <input type="search" name="busca" defaultValue={search} placeholder="Buscar nome, marca ou código" aria-label="Buscar peças anunciadas" />
          <button className="button">Buscar</button>
        </form>
      </div>
      <nav className="listed-tabs" aria-label="Filtrar por situação">
        {tabs.map(([value, label]) => (
          <Link key={value} href={href(value)} className={value === status ? "active" : undefined} aria-current={value === status ? "page" : undefined}>
            {label} <span>{count(value)}</span>
          </Link>
        ))}
      </nav>
      {items.length ? (
        <div className="listed-grid">
          {items.map((p) => (
            <article className="listed-card" key={p.id}>
              <Link href={"/produto/" + p.slug} className="listed-photo" aria-label={"Ver " + p.name + " na loja"}>
                <PieceImage src={p.image} name={p.name} />
                <span className="listed-status">
                  <Status value={p.status} />
                </span>
              </Link>
              <div className="listed-info">
                <span className="product-brand">{p.brand}</span>
                <strong>{p.name}</strong>
                <small className="muted">
                  Tam. {p.size} · {p.mode === "own" ? "Próprio" : "Consignado"} · {p.sku}
                </small>
                <div className="price">
                  <span>{brl(p.price)}</span>
                  {p.initial_price > p.price && <s>{brl(p.initial_price)}</s>}
                </div>
                <div className="listed-actions">
                  <Link href={"/produto/" + p.slug}>Ver na loja</Link>
                  {p.submission_id && <Link href={"/pecas/" + p.submission_id}>Ficha da peça</Link>}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">Nenhuma peça encontrada.</p>
      )}
    </section>
  );
}
