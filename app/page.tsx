import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Coins, RefreshCw, ScanLine, ShieldCheck, Sparkles, Tag } from "lucide-react";
import { rows } from "../lib/db";
import { NOT_IN_CART_HOLD_SQL, PRODUCT_SELECT, hideDemoSql, releaseExpiredReservations, type Product } from "../lib/shop";
import { commercial } from "../lib/workflow";
import { brandLogoVersions } from "../lib/brands";
import { BrandLogo } from "./brand-logo";
import { subscribe } from "./actions";
import { categoryLinks, Notice, ProductCard, slogan, TextLink } from "./ui";

export const dynamic = "force-dynamic";

const categorySubtitles: Record<string, string> = {
  roupas: "Alfaiataria, casacos e vestidos",
  bolsas: "Couro, tiracolo e estruturadas",
  calcados: "Mocassins, botas e scarpins",
  acessorios: "Lenços, cintos e óculos",
};

const sellerSteps = [
  ["01", "Cadastro simples", "Envie fotos reais e informações da peça diretamente pela sua conta."],
  ["02", "Proposta com 4 opções", "Escolha entre compra direta ou consignação, em dinheiro ou crédito com bonificação."],
  ["03", "Inspeção e repasse", "Recebemos fisicamente, inspecionamos e publicamos apenas peças aprovadas."],
];

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const batches = Math.min(50, Math.max(1, Math.floor(Number(query.lote) || 1)));
  const limit = batches * 12;
  await releaseExpiredReservations();
  const [products, brands, config, logos] = await Promise.all([
    rows<Product>(`${PRODUCT_SELECT} WHERE p.status='available' AND ${hideDemoSql()} AND ${NOT_IN_CART_HOLD_SQL} ORDER BY p.featured DESC,p.published_at DESC,p.id LIMIT $1`, [limit + 1]),
    rows<{ brand: string }>(`SELECT DISTINCT brand FROM products WHERE status='available' AND ${hideDemoSql("")} ORDER BY brand LIMIT 10`),
    commercial(),
    brandLogoVersions(),
  ]);
  const visibleProducts = products.slice(0, limit);

  return (
    <div className="home">
      <section className="wrap hero-section">
        <div className="hero-modern">
          <div className="hero-modern-copy">
            <p className="pill-kicker">
              <span className="pill-dot" aria-hidden="true" /> BRECHÓ PREMIUM ONLINE
            </p>
            <h1>
              {slogan === "O extraordinário merece uma nova história." ? (
                <>
                  O extraordinário merece uma <em>nova história.</em>
                </>
              ) : (
                slogan
              )}
            </h1>
            <p className="hero-copy">
              Peças únicas, selecionadas e inspecionadas fisicamente pela curadoria D Novo. Autenticidade, transparência e estilo que atravessa o tempo.
            </p>
            <div className="hero-links">
              <Link className="button primary" href="/comprar">
                Explorar a loja <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className="button" href="/venda">
                Vender minhas peças
              </Link>
            </div>
            <div className="hero-stats">
              <div>
                <strong>100%</strong>
                <span>Inspeção física real</span>
              </div>
              <div>
                <strong>4 opções</strong>
                <span>De proposta comercial</span>
              </div>
              <div>
                <strong>Preço fixo</strong>
                <span>Sem leilão ou chat</span>
              </div>
            </div>
          </div>

          <div className="hero-modern-media">
            <Image
              src="/images/editorial.webp"
              className="hero-image"
              alt="Editorial de moda circular com trench coat e bolsa de couro"
              fill
              priority
              sizes="(max-width: 950px) 100vw, 48vw"
            />
            <span className="hero-edition">CURADORIA ATUAL</span>
            <span className="hero-badge">
              <ShieldCheck size={16} aria-hidden="true" /> Curadoria presencial · 100% peças únicas
            </span>
          </div>
        </div>
      </section>

      <section className="wrap proof-modern" aria-label="Diferenciais D Novo">
        <div className="proof-card">
          <span className="proof-icon" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <div>
            <strong>Curadoria D Novo</strong>
            <small>Seleção criteriosa de conservação e estilo</small>
          </div>
        </div>
        <div className="proof-card">
          <span className="proof-icon" aria-hidden="true">
            <ScanLine size={18} />
          </span>
          <div>
            <strong>Inspeção física rigorosa</strong>
            <small>Toda peça é conferida antes da publicação</small>
          </div>
        </div>
        <div className="proof-card">
          <span className="proof-icon" aria-hidden="true">
            <Tag size={18} />
          </span>
          <div>
            <strong>Preço fixo transparente</strong>
            <small>Compra imediata sem negociação entre usuários</small>
          </div>
        </div>
        <div className="proof-card">
          <span className="proof-icon" aria-hidden="true">
            <RefreshCw size={18} />
          </span>
          <div>
            <strong>Compra direta ou consignação</strong>
            <small>Proposta comercial enviada antes do frete</small>
          </div>
        </div>
      </section>

      <section className="wrap coin-banner-section" aria-label="Comunidade DNovoCoin">
        <div className="coin-banner">
          <div className="coin-banner-copy">
            <span className="coin-banner-kicker">
              <Coins size={15} aria-hidden="true" /> DNOVOCOIN · MOEDA DA COMUNIDADE
            </span>
            <h2>Troque as roupas que você já não usa por DNovoCoin</h2>
            <p>
              Nesse mês de lançamento receba 10% de bônus sobre o valor da troca em DNovoCoin. Depois, use seu saldo para comprar outras peças com 10% de desconto.
            </p>
            <p>Todas as peças têm preços em reais e em DNovoCoin.</p>
          </div>
          <div className="coin-banner-actions">
            <Link className="button button-gold" href="/venda">
              Trocar minhas peças <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="wrap section home-new">
        <Notice query={query} />
        <div className="section-head">
          <div>
            <p className="eyebrow">RECÉM-CHEGADAS</p>
            <h2>Novidades da curadoria</h2>
          </div>
          <TextLink href="/novidades">Ver todas as novidades</TextLink>
        </div>
        {visibleProducts.length ? (
          <div className={batches === 1 ? "product-grid home-grid-compact" : "product-grid"}>
            {visibleProducts.map((item) => (
              <ProductCard key={item.id} item={item} back="/" coinConfig={config} />
            ))}
          </div>
        ) : (
          <p>Nenhuma peça disponível no momento.</p>
        )}
        {batches === 1 && (
          <div className="pager load-more mobile-only">
            <Link className="button primary" href="/novidades">
              Ver todas as novidades
            </Link>
          </div>
        )}
        {products.length > limit && (
          <div className={batches === 1 ? "pager load-more desktop-only" : "pager load-more"}>
            <Link className="button primary" href={"/?lote=" + (batches + 1)} scroll={false}>
              Ver mais
            </Link>
          </div>
        )}
        {visibleProducts.some((p) => p.demo) && <p className="muted demo-note">Acervo demonstrativo · imagens ilustrativas</p>}
      </section>

      <section className="wrap section categories home-categories">
        <div className="section-head">
          <div>
            <p className="eyebrow">EXPLORE POR CATEGORIA</p>
            <h2>Encontre sua próxima peça</h2>
          </div>
          <TextLink href="/comprar">Ver acervo completo</TextLink>
        </div>
        <div className="bento-categories">
          {categoryLinks.map(([name, slug], index) => (
            <Link href={"/" + slug} key={slug} className={`bento-card bento-card-${index}`}>
              <span className="bento-index">0{index + 1}</span>
              <span className="bento-footer">
                <span>
                  <strong>{name}</strong>
                  <small className="category-sub">{categorySubtitles[slug]}</small>
                </span>
                <span className="arrow-circle" aria-hidden="true">
                  <ArrowRight size={18} />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap section-tight">
        <div className="seller-modern">
          <div className="split">
            <div>
              <p className="eyebrow seller-eyebrow">COMPRE OU CONSIGNE CONOSCO</p>
              <h2>Abra espaço para novas histórias.</h2>
              <p>
                Envie fotos das suas peças. Apresentamos opções de compra direta e consignação antes que você envie qualquer item — sem intermediação direta entre usuários.
              </p>
              <div className="seller-cta">
                <Link className="button button-gold" href="/venda">
                  Enviar minhas peças <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="seller-steps">
              {sellerSteps.map(([num, title, desc]) => (
                <div className="seller-step" key={num}>
                  <span className="seller-step-num">{num}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {brands.length > 0 && (
        <section className="wrap section">
          <div className="section-head">
            <div>
              <p className="eyebrow">SELEÇÃO DE MARCAS</p>
              <h2>Marcas no acervo</h2>
            </div>
            <TextLink href="/marcas">Ver marcas</TextLink>
          </div>
          <div className="chips">
            {brands.map((b) => (
              <Link
                className={logos.has(b.brand) ? "brand-pill brand-pill-logo" : "brand-pill brand-pill-name"}
                key={b.brand}
                href={"/comprar?marca=" + encodeURIComponent(b.brand)}
              >
                {logos.has(b.brand) ? (
                  <BrandLogo brand={b.brand} version={logos.get(b.brand)} height={56} alt={b.brand} />
                ) : (
                  <span>{b.brand}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="wrap section">
        <div className="newsletter-card">
          <div>
            <p className="eyebrow">NEWSLETTER</p>
            <h2>Por dentro do acervo</h2>
            <p className="muted">Receba novidades da curadoria e seleções especiais por e-mail.</p>
          </div>
          <form action={subscribe} className="newsletter">
            <label htmlFor="newsletter">Seu e-mail</label>
            <div>
              <input id="newsletter" name="email" type="email" required placeholder="voce@exemplo.com" />
              <button className="button primary">Inscrever-se</button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
