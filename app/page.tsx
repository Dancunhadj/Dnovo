import Image from "next/image";
import Link from "next/link";
import { ArrowRight, RefreshCw, ScanLine, ShieldCheck, Sparkles, Tag } from "lucide-react";
import { rows } from "../lib/db";
import type { Product } from "../lib/shop";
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
  const [products, query, brands] = await Promise.all([
    rows<Product>("SELECT * FROM products WHERE status='available' ORDER BY featured DESC,published_at DESC LIMIT 4"),
    searchParams,
    rows<{ brand: string }>("SELECT DISTINCT brand FROM products WHERE status='available' ORDER BY brand LIMIT 10"),
  ]);

  return (
    <>
      <section className="hero-split">
        <div className="hero-split-copy">
          <div className="hero-split-inner">
            <p className="eyebrow"><span className="rule" /> BRECHÓ PREMIUM ONLINE</p>
            <h1>
              {slogan === "O extraordinário merece uma nova história." ? (
                <>O extraordinário merece uma <em>nova história.</em></>
              ) : (
                slogan
              )}
            </h1>
            <p className="hero-copy">
              Peças únicas, selecionadas e inspecionadas fisicamente pela curadoria D Novo. Autenticidade, transparência e estilo que atravessa o tempo.
            </p>
            <div className="hero-links">
              <Link className="button primary" href="/comprar">
                Explorar a loja <ArrowRight size={17} />
              </Link>
              <Link className="button" href="/venda">
                Vender minhas peças
              </Link>
            </div>
          </div>
        </div>

        <div className="hero-split-media">
          <Image
            src="/images/editorial.webp"
            className="hero-image"
            alt="Editorial de moda circular com trench coat e bolsa de couro"
            fill
            priority
            sizes="(max-width: 900px) 100vw, 50vw"
          />
          <span className="hero-badge">
            <ShieldCheck size={16} /> Curadoria presencial · 100% peças únicas
          </span>
        </div>
      </section>

      <div className="proof">
        <div className="wrap proof-inner">
          <span><Sparkles /> Curadoria D Novo</span>
          <span><ScanLine /> Inspeção física rigorosa</span>
          <span><Tag /> Preço fixo transparente</span>
          <span><RefreshCw /> Compra direta ou consignação</span>
        </div>
      </div>

      <section className="wrap section">
        <Notice query={query} />
        <div className="section-head">
          <div>
            <p className="eyebrow">RECÉM-CHEGADAS</p>
            <h2>Novidades da curadoria</h2>
          </div>
          <TextLink href="/novidades">Ver todas as novidades</TextLink>
        </div>
        {products.length ? (
          <div className="product-grid">
            {products.map((item) => (
              <ProductCard key={item.id} item={item} back="/" />
            ))}
          </div>
        ) : (
          <p>Nenhuma peça disponível no momento.</p>
        )}
        {products.some((p) => p.demo) && <p className="muted demo-note">Acervo demonstrativo · imagens ilustrativas</p>}
      </section>

      <section className="wrap section categories">
        <div className="section-head">
          <h2>Encontre sua próxima peça</h2>
        </div>
        <div className="category-grid">
          {categoryLinks.map(([name, slug]) => (
            <Link href={"/" + slug} key={slug}>
              <span>
                <strong>{name}</strong>
                <small className="category-sub">{categorySubtitles[slug]}</small>
              </span>
              <ArrowRight size={18} />
            </Link>
          ))}
        </div>
      </section>

      <section className="seller">
        <div className="wrap split">
          <div>
            <p className="eyebrow seller-eyebrow">COMPRE OU CONSIGNE CONOSCO</p>
            <h2>Abra espaço para novas histórias.</h2>
            <p>
              Envie fotos das suas peças. Apresentamos opções de compra direta e consignação antes que você envie qualquer item — sem intermediação direta entre usuários.
            </p>
            <div className="seller-cta">
              <Link className="button button-gold" href="/venda">
                Enviar minhas peças <ArrowRight size={17} />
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
      </section>

      {brands.length > 0 && (
        <section className="wrap section">
          <div className="section-head">
            <h2>Marcas no acervo</h2>
            <TextLink href="/marcas">Ver marcas</TextLink>
          </div>
          <div className="chips">
            {brands.map((b) => (
              <Link className="status" key={b.brand} href={"/comprar?marca=" + encodeURIComponent(b.brand)}>
                {b.brand}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="wrap section split">
        <div>
          <p className="eyebrow">NEWSLETTER</p>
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
      </section>
    </>
  );
}
