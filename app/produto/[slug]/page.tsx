import Link from "next/link";
import { notFound } from "next/navigation";
import { Coins, Heart, ScanLine, ShieldCheck, ShoppingCart, Sparkles, Truck } from "lucide-react";
import { one, rows } from "../../../lib/db";
import { currentUser } from "../../../lib/auth";
import { formatBpsPercent } from "../../../lib/money";
import { PRODUCT_SELECT, type Product } from "../../../lib/shop";
import { commercial } from "../../../lib/workflow";
import { brl, dnovoCoinFromPrice } from "../../../domain/rules";
import { productAction } from "../../actions";
import { Notice, PieceImage, ProductCard, Status } from "../../ui";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Pick<Params, "params">) {
  const { slug } = await params;
  const item = await one<Product>("SELECT name,description,demo FROM products WHERE slug=$1 AND status<>'withdrawn'", [slug]);
  return { title: item?.name ?? "Peça indisponível", description: item?.description, ...(item?.demo ? { robots: { index: false, follow: false } } : {}) };
}

export default async function ProductPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const [item, viewer, query, config] = await Promise.all([
    one<Product>(`${PRODUCT_SELECT} WHERE p.slug=$1 AND p.status<>'withdrawn'`, [slug]),
    currentUser(),
    searchParams,
    commercial(),
  ]);
  if (!item) notFound();
  const batches = Math.min(50, Math.max(1, Math.floor(Number(query.lote) || 1)));
  const limit = batches * 12;
  const [saved, related] = await Promise.all([
    viewer ? one("SELECT 1 FROM favorites WHERE product_id=$1 AND user_id=$2", [item.id, viewer.id]) : null,
    rows<Product>(
      `${PRODUCT_SELECT} WHERE p.id<>$2 AND p.status='available' ORDER BY CASE WHEN p.category=$1 THEN 0 ELSE 1 END, p.published_at DESC, p.id LIMIT $3`,
      [item.category, item.id, limit + 1],
    ),
  ]);
  const visibleRelated = related.slice(0, limit);
  const href = "/produto/" + slug;
  const discount = item.initial_price > item.price ? Math.round((100 * (item.initial_price - item.price)) / item.initial_price) : 0;

  return (
    <div className="wrap page product-page">
      <nav aria-label="Navegação estrutural" className="breadcrumb muted">
        <Link href="/">Início</Link>
        <span>/</span>
        <Link href="/comprar">Comprar</Link>
        <span>/</span>
        <span>{item.category}</span>
      </nav>
      <Notice query={query} />
      <div className="detail">
        {item.image ? (
          <a className="detail-photo" href={item.image} aria-label="Abrir fotografia em tamanho maior">
            <PieceImage src={item.image} name={item.name} priority />
          </a>
        ) : (
          <div className="detail-photo">
            <PieceImage name={item.name} />
          </div>
        )}
        <section className="detail-info">
          <p className="eyebrow">{item.brand}</p>
          <h1>{item.name}</h1>
          <Status value={item.status} />
          <div className="detail-pricing">
            <div className="price">
              <span>{brl(item.price)}</span>
              {discount > 0 && (
                <>
                  <s>{brl(item.initial_price)}</s>
                  <span className="discount-tag">-{discount}%</span>
                </>
              )}
            </div>
            <div className="coin-price detail-coin-price">
              <Coins size={16} aria-hidden="true" />
              <strong>{dnovoCoinFromPrice(item.price, config)}</strong>
              {config.coinDiscountBps > 0 && (
                <span className="coin-discount-tag">-{formatBpsPercent(config.coinDiscountBps)}% em DNovoCoin</span>
              )}
            </div>
          </div>
          {item.cashback_bps && item.cashback_min_amount ? (
            <div className="cashback-callout">
              <Sparkles size={16} aria-hidden="true" />
              <span>
                <strong>Promoção {item.cashback_name}:</strong> comprou {brl(item.cashback_min_amount)}, ganhou{" "}
                {formatBpsPercent(item.cashback_bps)}% de cashback em DNovoCoin.
              </span>
            </div>
          ) : null}
          <p>{item.description}</p>
          <dl className="spec-grid">
            {[
              ["Categoria", item.category],
              ["Tamanho", item.size],
              ["Cor", item.color],
              ["Material", item.material],
              ["Conservação", item.condition],
              ["Código", item.sku],
            ].map(([k, v]) => (
              <div className="spec-tile" key={k}>
                <dt>{k}</dt>
                <dd>{v || "Não informado"}</dd>
              </div>
            ))}
          </dl>
          {item.demo && <p className="muted">Peça demonstrativa · imagem ilustrativa</p>}
          <form action={productAction} className="buy-actions">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="back" value={href} />
            <button className="button primary grow" name="action" value="add" disabled={item.status !== "available"}>
              <ShoppingCart size={17} aria-hidden="true" />
              Adicionar ao carrinho
            </button>
            <button
              className="button heart-outline"
              name="action"
              value={saved ? "unfavorite" : "favorite"}
              aria-label={saved ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            >
              <Heart size={19} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
            </button>
          </form>
          <div className="trust-box">
            <span>
              <ScanLine size={16} aria-hidden="true" /> Peça única inspecionada fisicamente pela curadoria D Novo
            </span>
            <span>
              <ShieldCheck size={16} aria-hidden="true" /> Preço fixo transparente, sem negociação entre usuários
            </span>
            <span>
              <Truck size={16} aria-hidden="true" /> Frete calculado no checkout · <Link href="/devolucoes">Trocas e devoluções</Link>
            </span>
          </div>
        </section>
      </div>
      {item.status === "available" && (
        <form action={productAction} className="mobile-buy-bar" aria-label="Compra rápida">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="back" value={href} />
          <span className="mobile-buy-price">
            <strong>{brl(item.price)}</strong>
            <small>{dnovoCoinFromPrice(item.price, config)}</small>
          </span>
          <button className="button primary" name="action" value="add">
            <ShoppingCart size={17} aria-hidden="true" />
            Adicionar
          </button>
        </form>
      )}
      {visibleRelated.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Peças relacionadas</h2>
          </div>
          <div className="product-grid">
            {visibleRelated.map((p) => (
              <ProductCard key={p.id} item={p} back={href} coinConfig={config} />
            ))}
          </div>
          {related.length > limit && (
            <div className="pager load-more">
              <Link className="button primary" href={href + "?lote=" + (batches + 1)} scroll={false}>
                Ver mais
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
