import Link from "next/link";
import { PieceImage } from "./ui-image";
import { AlertCircle, ArrowRight, CheckCircle2, Coins, Heart, PackageOpen } from "lucide-react";
import { productAction } from "./actions";
import { brl, DEFAULT_COIN_DISCOUNT_BPS, dnovoCoinFromPrice, statusNames, retailSaving } from "../domain/rules";
import { formatBpsPercent } from "../lib/money";
import type { Product } from "../lib/shop";
import type { ReactNode } from "react";

export const siteName = process.env.DNOVO_BRAND_NAME || "D Novo";
export const slogan = process.env.DNOVO_SLOGAN || "O extraordinário merece uma nova história.";
export const categoryLinks = [
  ["Roupas", "roupas"],
  ["Bolsas", "bolsas"],
  ["Calçados", "calcados"],
  ["Acessórios", "acessorios"],
];

export function Notice({ query }: { query: Record<string, string | undefined> }) {
  return (
    <>
      {query.erro && (
        <p className="notice error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{query.erro}</span>
        </p>
      )}
      {query.ok && (
        <p className="notice" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{query.ok}</span>
        </p>
      )}
    </>
  );
}

export function PageTitle({ kicker, title, children }: { kicker?: string; title: string; children?: ReactNode }) {
  return (
    <div className="page-title">
      {kicker && <p className="eyebrow">{kicker}</p>}
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <PackageOpen size={28} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export { PieceImage };

export function ProductCard({
  item,
  back = "/comprar",
  saved = false,
  coinConfig,
}: {
  item: Product;
  back?: string;
  saved?: boolean;
  coinConfig?: { coinRateCents: number; coinDiscountBps: number };
}) {
  const badge = item.status === "available" ? null : statusNames[item.status] ?? item.status;
  const discount = item.initial_price > item.price ? Math.round((100 * (item.initial_price - item.price)) / item.initial_price) : 0;
  const saving = retailSaving(item);
  const coinDiscountBps = coinConfig?.coinDiscountBps ?? DEFAULT_COIN_DISCOUNT_BPS;
  return (
    <article className="product-card">
      <div className="product-photo">
        <Link href={"/produto/" + item.slug} aria-label={item.name}>
          <PieceImage src={item.image} name={item.name} />
          {item.image_alt && (
            <span className="product-photo-alt" aria-hidden="true">
              <PieceImage src={item.image_alt} name="" />
            </span>
          )}
          <span className="product-quick" aria-hidden="true">
            Ver detalhes
          </span>
        </Link>
        {(badge || (item.cashback_bps && item.cashback_bps > 0)) && (
          <div className="product-badges">
            {badge && <span className="product-badge">{badge}</span>}
            {item.cashback_bps && item.cashback_bps > 0 ? (
              <span className="cashback-badge">+{formatBpsPercent(item.cashback_bps)}% cashback</span>
            ) : null}
          </div>
        )}
        <form action={productAction} className="heart">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="back" value={back} />
          <button name="action" value={saved ? "unfavorite" : "favorite"} aria-label={saved ? "Remover dos favoritos" : "Adicionar aos favoritos"}>
            <Heart size={17} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </form>
      </div>
      <Link className="product-info" href={"/produto/" + item.slug}>
        <div className="product-meta-top">
          <span className="product-brand">{item.brand}</span>
          <span className="product-size">Tam. {item.size}</span>
        </div>
        <p>{item.name}</p>
        <small>{item.condition}</small>
        <div className="price">
          <span>{brl(item.price)}</span>
          {discount > 0 && (
            <>
              <s>{brl(item.initial_price)}</s>
              <span className="discount-tag">-{discount}%</span>
            </>
          )}
        </div>
        {saving > 0 && <span className="saving-tag">Economize {brl(saving)}</span>}
        <div className="coin-price">
          <Coins size={14} aria-hidden="true" />
          <span>{dnovoCoinFromPrice(item.price, coinConfig)}</span>
          {coinDiscountBps > 0 && <span className="coin-discount-tag">-{formatBpsPercent(coinDiscountBps)}%</span>}
        </div>
        {item.free_shipping && <small className="free-shipping-tag">Frete grátis</small>}
      </Link>
    </article>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="text-link" href={href}>
      {children}
      <ArrowRight size={15} aria-hidden="true" />
    </Link>
  );
}

const statusTone: Record<string, string> = {
  approved: "status-approved",
  rejected: "status-rejected",
  divergence: "status-divergence",
};

export function Status({ value }: { value: string }) {
  return <span className={statusTone[value] ? `status ${statusTone[value]}` : "status"}>{statusNames[value] ?? value}</span>;
}
