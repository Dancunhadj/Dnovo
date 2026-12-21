import { assertPermission, type User } from "./auth";
import { database, one, rows, type Queryable } from "./db";
import { audit } from "./workflow";

export type CouponScope = "pieces" | "shipping" | "all";
export const couponScopes = ["pieces", "shipping", "all"] as const;
export const scopeLabel: Record<CouponScope, string> = { pieces: "nas peças", shipping: "no frete", all: "nas peças e no frete" };
export type Coupon = {
  id: string; code: string; kind: "percent" | "fixed"; scope: CouponScope; value: number; min_amount: number;
  max_uses: number | null; expires_at: string | null; active: boolean; created_at: string; uses?: number; expired?: boolean;
};

/** Códigos em maiúsculas, sem espaços: letras, números, - e _. */
export function normalizeCouponCode(value: unknown) {
  return String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
}
export function isValidCouponCode(code: string) {
  return /^[A-Z0-9_-]{3,30}$/.test(code);
}
/** Desconto em centavos sobre o subtotal das peças (nunca maior que o subtotal). */
export function couponDiscount(coupon: Pick<Coupon, "kind" | "value">, subtotal: number) {
  const raw = coupon.kind === "percent" ? Math.floor(subtotal * coupon.value / 10000) : coupon.value;
  return Math.max(0, Math.min(subtotal, raw));
}
/** Divide o desconto entre peças e frete conforme o alcance do cupom. Valor fixo em "all" abate primeiro das peças. */
export function couponSplit(coupon: Pick<Coupon, "kind" | "value"> & { scope?: CouponScope | null }, subtotal: number, shipping: number) {
  const scope = coupon.scope ?? "pieces";
  if (scope === "pieces") return { pieces: couponDiscount(coupon, subtotal), shipping: 0 };
  if (scope === "shipping") return { pieces: 0, shipping: couponDiscount(coupon, shipping) };
  if (coupon.kind === "percent") return { pieces: couponDiscount(coupon, subtotal), shipping: couponDiscount(coupon, shipping) };
  const pieces = couponDiscount(coupon, subtotal);
  return { pieces, shipping: couponDiscount({ kind: "fixed", value: coupon.value - pieces }, shipping) };
}
export function describeCoupon(coupon: Pick<Coupon, "kind" | "value"> & { scope?: CouponScope | null }) {
  const scope = scopeLabel[coupon.scope ?? "pieces"];
  if (coupon.kind === "percent" && coupon.value >= 10000 && coupon.scope === "shipping") return "Frete grátis";
  return coupon.kind === "percent"
    ? `${(coupon.value / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% de desconto ${scope}`
    : `${(coupon.value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} de desconto ${scope}`;
}

const USES_SQL = "(SELECT count(*) FROM orders o WHERE o.coupon_id=c.id AND o.status<>'cancelled')";

export async function listCoupons() {
  return (await rows<Coupon>(`SELECT c.*,${USES_SQL}::int uses,(c.expires_at IS NOT NULL AND c.expires_at<now()) expired FROM coupons c ORDER BY c.created_at DESC`)).map(c => ({ ...c, uses: Number(c.uses ?? 0) }));
}

export async function createCoupon(actor: User, input: { code: string; kind: "percent" | "fixed"; scope?: CouponScope; value: number; minAmount: number; maxUses: number | null; expiresAt: string | null }) {
  assertPermission(actor, "catalog");
  const code = normalizeCouponCode(input.code);
  if (!isValidCouponCode(code)) throw new Error("Código do cupom: 3 a 30 caracteres, só letras, números, - ou _.");
  if (await one("SELECT 1 FROM coupons WHERE code=$1", [code])) throw new Error("Já existe um cupom com esse código.");
  const created = await one<{ id: string }>(
    "INSERT INTO coupons(code,kind,value,min_amount,max_uses,expires_at,created_by,scope) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
    [code, input.kind, input.value, input.minAmount, input.maxUses, input.expiresAt, actor.id, input.scope ?? "pieces"],
  );
  await audit(await database(), actor.id, "coupon", created.id, "created", { code });
  return created.id;
}

export async function setCouponActive(actor: User, id: string, active: boolean) {
  assertPermission(actor, "catalog");
  await rows("UPDATE coupons SET active=$2 WHERE id=$1", [id, active]);
}

export async function deleteCoupon(actor: User, id: string) {
  assertPermission(actor, "catalog");
  if (await one("SELECT 1 FROM orders WHERE coupon_id=$1 LIMIT 1", [id])) throw new Error("Cupom já usado em pedido: pause em vez de excluir.");
  await rows("DELETE FROM coupons WHERE id=$1", [id]);
}

/** Valida o cupom dentro da transação do checkout (trava a linha para respeitar o limite de usos). */
export async function redeemableCoupon(code: string, userId: string, subtotal: number, shipping: number, tx: Queryable) {
  const normalized = normalizeCouponCode(code);
  if (!normalized) return null;
  const coupon = await one<Coupon & { expired: boolean }>(
    "SELECT c.*, (c.expires_at IS NOT NULL AND c.expires_at<now()) expired FROM coupons c WHERE c.code=$1 FOR UPDATE",
    [normalized], tx,
  );
  if (!coupon || !coupon.active) throw new Error("Cupom inválido ou inativo.");
  if (coupon.expired) throw new Error("Este cupom expirou.");
  if (subtotal < coupon.min_amount) {
    throw new Error(`Este cupom vale para compras a partir de ${(coupon.min_amount / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`);
  }
  if (coupon.max_uses != null) {
    const used = await one<{ n: number }>("SELECT count(*)::int n FROM orders WHERE coupon_id=$1 AND status<>'cancelled'", [coupon.id], tx);
    if (Number(used?.n ?? 0) >= coupon.max_uses) throw new Error("Este cupom esgotou.");
  }
  if (await one("SELECT 1 FROM orders WHERE coupon_id=$1 AND user_id=$2 AND status<>'cancelled' LIMIT 1", [coupon.id, userId], tx)) {
    throw new Error("Você já usou este cupom.");
  }
  const split = couponSplit(coupon, subtotal, shipping);
  if (coupon.scope === "shipping" && shipping === 0) throw new Error("Este cupom é de frete e seu pedido já está com frete grátis.");
  return { coupon, discount: split.pieces, shippingDiscount: split.shipping };
}
