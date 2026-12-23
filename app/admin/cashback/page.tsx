import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { currentUser, permitted } from "../../../lib/auth";
import { listCashbackPromotions } from "../../../lib/cashback";
import { rows } from "../../../lib/db";
import { formatBpsPercent } from "../../../lib/money";
import { PRODUCT_SELECT, type Product } from "../../../lib/shop";
import { commercial } from "../../../lib/workflow";
import { brl, dnovoCoinFromPrice } from "../../../domain/rules";
import { assignCashbackAction, createCashbackAction, toggleCashbackAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Empty, Notice, PageTitle, PieceImage, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Promoções de cashback", robots: { index: false, follow: false } };

export default async function AdminCashbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "pricing")) notFound();

  const query = await searchParams;
  const term = (query.q ?? "").trim().slice(0, 80);
  const filter = query.filtro ?? "todas";

  const [promotions, products, config] = await Promise.all([
    listCashbackPromotions(),
    rows<Product>(
      `${PRODUCT_SELECT}
       WHERE p.status IN ('available', 'reserved')
         AND ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.brand ILIKE '%' || $1 || '%' OR p.sku ILIKE '%' || $1 || '%')
         AND ($2 = 'todas'
           OR ($2 = 'com-cashback' AND p.cashback_promotion_id IS NOT NULL)
           OR ($2 = 'sem-cashback' AND p.cashback_promotion_id IS NULL))
       ORDER BY p.published_at DESC, p.id
       LIMIT 100`,
      [term, ["todas", "com-cashback", "sem-cashback"].includes(filter) ? filter : "todas"],
    ),
    commercial(),
  ]);

  const activePromos = promotions.filter((p) => p.active);

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="PROMOÇÕES" title="Promoções de cashback">
        <p>
          Crie regras prévias de cashback (ex.: comprou R$ 100,00, ganhou 15% de cashback) e escolha quais peças do catálogo participam. O cashback aprovado é creditado em DNovoCoin na carteira do comprador.
        </p>
      </PageTitle>
      <Notice query={query} />

      <div className="split">
        <form action={createCashbackAction} className="panel stack">
          <h3>Nova promoção de cashback</h3>
          <p className="muted">Exemplo: comprou R$ 100,00, ganhou 15% de cashback em DNovoCoin.</p>
          <label>
            Nome da promoção
            <input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Cashback Especial 15%" />
          </label>
          <div className="fields">
            <label>
              Compra mínima (R$)
              <input name="minAmount" type="text" inputMode="decimal" defaultValue="100,00" required />
            </label>
            <label>
              Percentual de cashback (%)
              <input name="cashbackPercent" type="text" inputMode="decimal" defaultValue="15" required />
            </label>
          </div>
          <SubmitButton>Criar promoção de cashback</SubmitButton>
        </form>

        <section className="panel stack">
          <h3>Promoções criadas</h3>
          {promotions.length === 0 ? (
            <Empty>Nenhuma promoção de cashback criada ainda.</Empty>
          ) : (
            <div className="stack">
              {promotions.map((promo) => (
                <article className="cashback-promo-card" key={promo.id}>
                  <div className="row">
                    <div>
                      <strong>{promo.name}</strong>
                      <p className="muted">
                        Comprou {brl(promo.min_amount)}, ganhou {formatBpsPercent(promo.cashback_bps)}% de cashback ·{" "}
                        {promo.products_count ?? 0} peça(s)
                      </p>
                    </div>
                    <span className={promo.active ? "status status-approved" : "status"}>
                      {promo.active ? "Ativa" : "Pausada"}
                    </span>
                  </div>
                  <form action={toggleCashbackAction}>
                    <input type="hidden" name="id" value={promo.id} />
                    <input type="hidden" name="active" value={promo.active ? "false" : "true"} />
                    <button className="button">{promo.active ? "Pausar promoção" : "Reativar promoção"}</button>
                  </form>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel stack cashback-assign-section">
        <div className="section-head">
          <div>
            <h3>Vincular peças à promoção de cashback</h3>
            <p className="muted">Selecione uma ou mais peças do catálogo para ativar ou remover a promoção.</p>
          </div>
        </div>

        <form method="get" className="filters-primary">
          <label>
            Buscar peça
            <input name="q" type="search" defaultValue={term} placeholder="Nome, marca ou SKU" />
          </label>
          <label>
            Situação
            <select name="filtro" defaultValue={filter}>
              <option value="todas">Todas as peças</option>
              <option value="com-cashback">Com cashback ativo</option>
              <option value="sem-cashback">Sem cashback</option>
            </select>
          </label>
          <div className="inline">
            <button className="button">Filtrar</button>
            {(term || filter !== "todas") && (
              <Link className="text-link" href="/admin/cashback">
                Limpar
              </Link>
            )}
          </div>
        </form>

        {products.length === 0 ? (
          <Empty>Nenhuma peça disponível corresponde ao filtro.</Empty>
        ) : (
          <form action={assignCashbackAction} className="stack">
            <input type="hidden" name="back" value="/admin/cashback" />
            <div className="cashback-toolbar">
              <label className="grow">
                Promoção para aplicar às peças marcadas
                <select name="promotionId" defaultValue={activePromos[0]?.id ?? ""}>
                  <option value="">Remover promoção de cashback das peças selecionadas</option>
                  {activePromos.map((promo) => (
                    <option key={promo.id} value={promo.id}>
                      {promo.name} — comprou {brl(promo.min_amount)}, ganhou {formatBpsPercent(promo.cashback_bps)}%
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton>Aplicar às peças selecionadas</SubmitButton>
            </div>

            <div className="cashback-pieces-list">
              {products.map((product) => (
                <label className="cashback-piece-row" key={product.id}>
                  <input type="checkbox" name="products" value={product.id} />
                  <div className="thumb">
                    <PieceImage src={product.image} name={product.name} />
                  </div>
                  <div className="grow">
                    <strong>{product.name}</strong>
                    <p className="muted">
                      {product.brand} · SKU {product.sku} · {brl(product.price)} ({dnovoCoinFromPrice(product.price, config)})
                    </p>
                  </div>
                  {product.cashback_bps ? (
                    <span className="discount-tag">
                      <Sparkles size={13} aria-hidden="true" /> {product.cashback_name} (+{formatBpsPercent(product.cashback_bps)}%)
                    </span>
                  ) : (
                    <span className="muted">Sem cashback</span>
                  )}
                </label>
              ))}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
