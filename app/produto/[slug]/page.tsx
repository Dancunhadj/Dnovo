import Link from "next/link";
import { notFound } from "next/navigation";
import { Coins, Heart, ScanLine, ShieldCheck, ShoppingCart, Sparkles, Truck } from "lucide-react";
import { one, rows } from "../../../lib/db";
import { currentUser, permitted } from "../../../lib/auth";
import { formatBpsPercent } from "../../../lib/money";
import { NOT_IN_CART_HOLD_SQL, PRODUCT_SELECT, hideDemoSql, canViewSoldProduct, cartHold, releaseExpiredReservations, type Product } from "../../../lib/shop";
import { commercial } from "../../../lib/workflow";
import { brl, dnovoCoinFromPrice } from "../../../domain/rules";
import { listMeasures, publicFlaws } from "../../../domain/measures";
import { pieceImpact } from "../../../domain/impact";
import { productAction } from "../../actions";
import { Notice, ProductCard, Status } from "../../ui";
import { PlanetImpact } from "../../planet-impact";
import { ProductGallery } from "../../product-gallery";
import { ShippingCalculator } from "../../shipping-calculator";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Pick<Params, "params">) {
  const { slug } = await params;
  const item = await one<Product>(`SELECT name,description,demo,status FROM products p WHERE slug=$1 AND status<>'withdrawn' AND ${hideDemoSql()}`, [slug]);
  if (!item || item.status === "sold") return { title: "Peça indisponível", robots: { index: false, follow: false } };
  return { title: item.name, description: item.description, ...(item.demo ? { robots: { index: false, follow: false } } : {}) };
}

export default async function ProductPage({ params, searchParams }: Params) {
  const { slug } = await params;
  await releaseExpiredReservations();
  const [item, viewer, query, config] = await Promise.all([
    one<Product>(`${PRODUCT_SELECT} WHERE p.slug=$1 AND p.status<>'withdrawn' AND ${hideDemoSql()}`, [slug]),
    currentUser(),
    searchParams,
    commercial(),
  ]);
  if (!item) notFound();
  if (item.status === "sold" && !(await canViewSoldProduct(viewer, item))) notFound();
  const batches = Math.min(50, Math.max(1, Math.floor(Number(query.lote) || 1)));
  const limit = batches * 12;
  const [saved, related, photos, hold, submission] = await Promise.all([
    viewer ? one("SELECT 1 FROM favorites WHERE product_id=$1 AND user_id=$2", [item.id, viewer.id]) : null,
    rows<Product>(
      `${PRODUCT_SELECT} WHERE p.id<>$2 AND p.status='available' AND ${hideDemoSql()} AND ${NOT_IN_CART_HOLD_SQL} ORDER BY CASE WHEN p.category=$1 THEN 0 ELSE 1 END, p.published_at DESC, p.id LIMIT $3`,
      [item.category, item.id, limit + 1],
    ),
    item.demo ? [] : rows<{ id: string }>("SELECT id FROM photos WHERE submission_id=(SELECT submission_id FROM products WHERE id=$1) AND stage='submission' ORDER BY position", [item.id]),
    item.status === "available" ? cartHold(item.id) : null,
    item.demo ? null : one<{ details: Record<string, unknown> | null }>("SELECT details FROM submissions WHERE id=(SELECT submission_id FROM products WHERE id=$1)", [item.id]),
  ]);
  const heldByOther = Boolean(hold && hold.user_id !== viewer?.id);
  const canBuy = item.status === "available" && !heldByOther;
  const gallery = [...new Set([item.image, ...photos.map((photo) => "/api/fotos/" + photo.id)].filter((src): src is string => Boolean(src)))];
  const visibleRelated = related.slice(0, limit);
  const href = "/produto/" + slug;
  const discount = item.initial_price > item.price ? Math.round((100 * (item.initial_price - item.price)) / item.initial_price) : 0;

  const retail = item.retail_price && item.retail_price > item.price ? item.retail_price : null;
  const flaws = publicFlaws(submission?.details);
  const impact = pieceImpact(item.category, item.item);

  return (
    <div className="wrap page product-page">
      <nav aria-label="Navegação estrutural" className="breadcrumb muted">
        <Link href="/">Início</Link>
        <span>/</span>
        <Link href="/comprar">Comprar</Link>
        <span>/</span>
        <Link href={"/comprar?categoria=" + encodeURIComponent(item.category)}>{item.category}</Link>
      </nav>
      <Notice query={query} />
      {viewer && permitted(viewer, "catalog") && <p><Link className="button" href={"/admin/produtos/" + item.id}>Editar peça</Link></p>}
      <div className="detail">
        <ProductGallery images={gallery} name={item.name} />
        <section className="detail-info">
          <p className="eyebrow">{item.brand}</p>
          <h1>{item.name}</h1>
          <div className="detail-facts">
            <span>Tamanho <strong>{item.size}</strong></span>
            <span>Conservação <strong>{item.condition}</strong></span>
            {item.status !== "available" && <Status value={item.status} />}
          </div>
          <div className="detail-pricing">
            <div className="price">
              <span>{brl(item.price)}</span>
              {discount > 0 && (
                <>
                  <s>{brl(item.initial_price)}</s>
                  <span className="discount-tag">-{discount}%</span>
                </>
              )}
              {retail && <span className="saving-tag">Economize {brl(retail - item.price)}</span>}
            </div>
            {retail && <p className="retail-price">Preço de referência no varejo: {brl(retail)}</p>}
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
          {hold && heldByOther && (
            <p className="notice">Esta peça está no carrinho de outra cliente. Ela volta a ficar disponível em até {hold.minutes} min.</p>
          )}
          {hold && !heldByOther && <p className="muted">Peça reservada no seu carrinho por mais {hold.minutes} min.</p>}
          <form action={productAction} className="buy-actions">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="back" value={href} />
            <button className="button primary grow" name="action" value="add" disabled={!canBuy}>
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
          {item.status === "available" && (item.free_shipping ? <p className="shipping-free"><Truck size={16} aria-hidden="true" /> Frete grátis nesta peça (promoção)</p> : <ShippingCalculator />)}
          <div className="trust-box">
            <span>
              <ScanLine size={16} aria-hidden="true" /> Peça única inspecionada fisicamente pela curadoria D Novo
            </span>
            <span>
              <ShieldCheck size={16} aria-hidden="true" /> Preço fixo transparente, sem negociação entre usuários
            </span>
            <span>
              <Truck size={16} aria-hidden="true" /> Envio para todo o Brasil · <Link href="/devolucoes">Trocas e devoluções</Link>
            </span>
          </div>
          <p>{item.description}</p>
          <dl className="spec-grid">
            {[
              ["Categoria", item.category],
              ["Item", item.item],
              ["Gênero", item.gender],
              ["Faixa", item.age_group],
              ["Tamanho", item.size],
              ...listMeasures(submission?.details),
              ["Cor", item.color],
              ["Material", item.material],
              ["Conservação", item.condition],
              ["Código", item.sku],
            ].filter(([k, v]) => v || !["Item", "Gênero", "Faixa"].includes(k)).map(([k, v]) => (
              <div className="spec-tile" key={k}>
                <dt>{k}</dt>
                <dd>{v || "Não informado"}</dd>
              </div>
            ))}
          </dl>
          <p className="muted">As medidas podem sofrer variações.</p>
          {flaws && (
            <section className="piece-flaws">
              <h2>Defeitos e sinais de uso</h2>
              <p>{flaws}</p>
            </section>
          )}
          {impact && <PlanetImpact impact={impact} />}
          {item.demo && <p className="muted">Peça demonstrativa · imagem ilustrativa</p>}
        </section>
      </div>
      {canBuy && (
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
