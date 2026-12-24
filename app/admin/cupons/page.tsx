import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { describeCoupon, listCoupons, type Coupon } from "../../../lib/coupons";
import { brl } from "../../../domain/rules";
import { couponAction, createCouponAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cupons de desconto", robots: { index: false, follow: false } };

export default async function AdminCouponsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const [query, coupons] = await Promise.all([searchParams, listCoupons()]);
  const general = coupons.filter((c) => !c.user_id);
  const personal = coupons.filter((c) => c.user_id);

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="PROMOÇÕES" title="Cupons de desconto">
        <p>Crie códigos de desconto para a cliente digitar no checkout. O desconto vale para as peças, para o frete ou para os dois (frete grátis = frete com 100%). Cada cliente usa o mesmo cupom uma vez.</p>
      </PageTitle>
      <Notice query={query} />
      <div className="split">
        <form action={createCouponAction} className="panel stack">
          <h3>Novo cupom</h3>
          <label>
            Código
            <input name="code" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_\-]{3,30}" placeholder="Ex.: BEMVINDA10" style={{ textTransform: "uppercase" }} />
          </label>
          <div className="fields">
            <label>
              Tipo
              <select name="kind" defaultValue="percent">
                <option value="percent">Percentual (%)</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
            </label>
            <label>
              Vale para
              <select name="scope" defaultValue="pieces">
                <option value="pieces">Peças</option>
                <option value="shipping">Frete</option>
                <option value="all">Peças e frete</option>
              </select>
            </label>
            <label>
              Desconto
              <input name="value" type="text" inputMode="decimal" required placeholder="10, 100 ou 50,00" />
            </label>
            <label>
              Compra mínima (R$)
              <input name="minAmount" type="text" inputMode="decimal" defaultValue="0,00" />
            </label>
            <label>
              Limite de usos
              <input name="maxUses" type="number" min={1} placeholder="Sem limite" />
            </label>
            <label>
              Válido até
              <input name="expiresAt" type="date" />
            </label>
          </div>
          <SubmitButton>Criar cupom</SubmitButton>
        </form>

        <section className="panel stack">
          <h3>Cupons criados</h3>
          {general.length === 0 ? (
            <Empty>Nenhum cupom criado ainda.</Empty>
          ) : (
            <div className="stack">
              {general.map((c) => <CouponCard coupon={c} key={c.id} />)}
            </div>
          )}
          {personal.length > 0 && (
            <details>
              <summary>Boas-vindas, um por cliente ({personal.length})</summary>
              <div className="stack">{personal.map((c) => <CouponCard coupon={c} key={c.id} />)}</div>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}

function CouponCard({ coupon: c }: { coupon: Coupon }) {
  const expired = Boolean(c.expired);
  const soldOut = c.max_uses != null && (c.uses ?? 0) >= c.max_uses;
  const label = !c.active ? "Pausado" : expired ? "Expirado" : soldOut ? "Esgotado" : "Ativo";
  return (
    <article className="cashback-promo-card">
      <div className="row">
        <div>
          <strong>{c.code}</strong>
          <p className="muted">
            {c.user_id ? `${c.user_name ?? "Cliente"} · ` : ""}{describeCoupon(c)}
            {c.min_amount > 0 ? ` · compra mínima ${brl(c.min_amount)}` : ""}
            {` · ${c.uses ?? 0}${c.max_uses != null ? "/" + c.max_uses : ""} uso(s)`}
            {c.expires_at ? ` · até ${new Date(c.expires_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}
          </p>
        </div>
        <span className={label === "Ativo" ? "status status-approved" : "status"}>{label}</span>
      </div>
      <div className="inline">
        <form action={couponAction}>
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="action" value={c.active ? "pause" : "activate"} />
          <button className="button">{c.active ? "Pausar" : "Reativar"}</button>
        </form>
        {(c.uses ?? 0) === 0 && (
          <form action={couponAction}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="action" value="delete" />
            <button className="button">Excluir</button>
          </form>
        )}
      </div>
    </article>
  );
}
