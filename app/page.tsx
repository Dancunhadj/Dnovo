import Image from "next/image";
import Link from "next/link";
import { Coins } from "lucide-react";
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
  ["Cadastro simples", "Envie fotos reais e informações da peça diretamente pela sua conta."],
  ["Proposta com 4 opções", "Escolha entre compra direta ou consignação, em dinheiro ou crédito com bonificação."],
  ["Inspeção e repasse", "Recebemos fisicamente, inspecionamos e publicamos apenas peças aprovadas."],
];

const promises = [
  ["Curadoria D Novo", "Seleção criteriosa de conservação e estilo."],
  ["Inspeção física", "Toda peça é conferida antes da publicação."],
  ["Preço fixo", "Compra imediata, sem negociação entre usuários."],
  ["Compra direta ou consignação", "Proposta comercial enviada antes do frete."],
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
      <section className="hero">
        <div className="hero-media">
          <Image
            src="/images/editorial.webp"
            className="hero-image"
            alt="Mulher de trench coat com bolsa de couro vinho"
            fill
            priority
            sizes="100vw"
          />
        </div>
        <div className="wrap hero-copy">
          <h1>{slogan}</h1>
          <p>Peças únicas, selecionadas e inspecionadas fisicamente pela curadoria D Novo.</p>
          <div className="hero-links">
            <Link className="button primary" href="/comprar">
              Explorar a loja
            </Link>
            <Link className="button" href="/venda">
              Vender minhas peças
            </Link>
          </div>
        </div>
      </section>

      <section className="wrap section">
        <Notice query={query} />
        <div className="section-head">
          <h2>Novidades da curadoria</h2>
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

      <section className="category-band" aria-label="Categorias">
        <div className="wrap category-words">
          {categoryLinks.map(([name, slug]) => (
            <Link href={"/" + slug} key={slug}>
              <strong>{name}</strong>
              <small>{categorySubtitles[slug]}</small>
            </Link>
          ))}
        </div>
      </section>

      <dl className="wrap promises">
        {promises.map(([title, text]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>

      <div className="sell-band">
        <section className="sell-main">
          <h2>Abra espaço para novas histórias.</h2>
          <p>
            Envie fotos das suas peças. Apresentamos opções de compra direta e consignação antes que você envie qualquer item, sem intermediação direta entre usuários.
          </p>
          <ol className="sell-steps">
            {sellerSteps.map(([title, text]) => (
              <li key={title}>
                <span>
                  <strong>{title}</strong>
                  {text}
                </span>
              </li>
            ))}
          </ol>
          <Link className="button button-gold" href="/venda">
            Enviar minhas peças
          </Link>
        </section>
        <section className="sell-coin" aria-label="DNovoCoin, a moeda da comunidade">
          <Coins size={40} aria-hidden="true" />
          <h2>Troque as roupas que você já não usa por DNovoCoin</h2>
          <p>
            Nesse mês de lançamento receba 10% de bônus sobre o valor da troca em DNovoCoin. Depois, use seu saldo para comprar outras peças com 10% de desconto.
          </p>
          <p>Todas as peças têm preços em reais e em DNovoCoin.</p>
          <Link className="button primary" href="/venda">
            Trocar minhas peças
          </Link>
        </section>
      </div>

      {brands.length > 0 && (
        <section className="wrap section">
          <div className="section-head">
            <h2>Marcas no acervo</h2>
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

      <section className="newsletter-band">
        <div className="wrap newsletter-inner">
          <div>
            <h2>Por dentro do acervo</h2>
            <p>Receba novidades da curadoria e seleções especiais por e-mail.</p>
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
