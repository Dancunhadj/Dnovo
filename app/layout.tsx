import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Heart, ShoppingCart, Tag, UserRound } from "lucide-react";
import { currentUser } from "../lib/auth";
import { one } from "../lib/db";
import { BottomNav } from "./bottom-nav";
import { BrandMark } from "./brand-mark";
import { MobileMenu } from "./mobile-menu";
import { NavLink } from "./nav-links";
import { SearchField, SearchForm } from "./search-form";
import { categoryLinks, siteName } from "./ui";
import { WelcomePopup } from "./welcome-popup";
import "./style.css";

export const metadata: Metadata = {
  title: { default: "D Novo | Moda circular, com curadoria", template: "%s | D Novo" },
  description: "Brechó premium online. Peças únicas, selecionadas e inspecionadas pelo D Novo.",
  robots: { index: process.env.DNOVO_DEMO !== "1", follow: process.env.DNOVO_DEMO !== "1" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let actorName: string | null = null;
  let cartCount = 0;

  try {
    const actor = await currentUser();
    if (actor) {
      actorName = actor.name.split(" ")[0] || "Conta";
      const countRow = await one<{ total: number }>("SELECT count(*)::int total FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=$1 AND p.status IN ('available','reserved')", [actor.id]);
      cartCount = countRow?.total ?? 0;
    }
  } catch {
    // Rotas estáticas (ex: /_not-found) não acessam sessão/banco durante prerender.
  }

  return (
    <html lang="pt-BR">
      <head>
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-55PPR3QC" />
        <script
          dangerouslySetInnerHTML={{
            __html: "window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag('js', new Date());",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&display=swap"
        />
      </head>
      <body>
        <a className="skip" href="#conteudo">
          Ir para conteúdo
        </a>
        <div className="announcement">
          <span className="announcement-long">MODA PREMIUM COM UM NOVO PROPÓSITO</span>
          <span className="announcement-dot" aria-hidden="true">•</span> BRECHÓ PREMIUM ON-LINE
        </div>
        <header>
          <div className="header-inner wrap">
            <Link href="/" className="wordmark" aria-label="D Novo, página inicial">
              <BrandMark size={34} />
              <span>
                {siteName}
                <i>.</i>
              </span>
            </Link>
            <Suspense fallback={<SearchField />}>
              <SearchForm />
            </Suspense>
            <div className="utilities">
              <Link className="nav-cta" href="/venda">
                <Tag size={16} aria-hidden="true" /> Venda suas peças
              </Link>
              <Link href="/favoritos" className="utility-link utility-secondary" aria-label="Favoritos">
                <Heart size={19} aria-hidden="true" />
                <span className="utility-label">Favoritos</span>
              </Link>
              <Link href="/conta" className="utility-link utility-secondary" aria-label="Minha conta">
                <UserRound size={19} aria-hidden="true" />
                <span className="utility-label">{actorName ?? "Entrar"}</span>
              </Link>
              <Link
                href="/carrinho"
                className="utility-link"
                aria-label={cartCount > 0 ? `Carrinho (${cartCount})` : "Carrinho"}
              >
                <ShoppingCart size={19} aria-hidden="true" />
                <span className="utility-label">Carrinho</span>
                {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
              </Link>
              <MobileMenu
                shop={[
                  { href: "/novidades", label: "Novidades" },
                  ...categoryLinks.map(([name, slug]) => ({ href: "/" + slug, label: name })),
                  { href: "/ofertas", label: "Ofertas" },
                  { href: "/marcas", label: "Marcas" },
                  { href: "/comprar", label: "Ver todo o acervo" },
                ]}
                more={[
                  { href: "/conta", label: actorName ? "Minha conta" : "Entrar ou criar conta" },
                  { href: "/favoritos", label: "Favoritos" },
                  { href: "/como-funciona", label: "Como funciona" },
                  { href: "/faq", label: "Perguntas frequentes" },
                  { href: "/sobre", label: "Sobre o D Novo" },
                ]}
              />
            </div>
          </div>
          <nav aria-label="Categorias" className="main-nav">
            <div className="wrap">
              <NavLink href="/novidades">Novidades</NavLink>
              {categoryLinks.map(([name, slug]) => (
                <NavLink key={slug} href={"/" + slug}>
                  {name}
                </NavLink>
              ))}
              <NavLink href="/marcas">Marcas</NavLink>
              <NavLink href="/ofertas">Ofertas</NavLink>
              <NavLink href="/como-funciona">Como funciona</NavLink>
            </div>
          </nav>
        </header>
        <main id="conteudo">{children}</main>
        <footer>
          <div className="wrap footer-grid">
            <div>
              <Link className="wordmark" href="/">
                <BrandMark size={34} />
                <span>
                  {siteName}
                  <i>.</i>
                </span>
              </Link>
              <p>Brechó premium online. Moda circular com curadoria presencial e transparência.</p>
            </div>
            <div>
              <strong>Explorar</strong>
              <Link href="/comprar">Comprar</Link>
              <Link href="/marcas">Marcas</Link>
              <Link href="/ofertas">Ofertas</Link>
            </div>
            <div>
              <strong>D Novo</strong>
              <Link href="/sobre">Sobre</Link>
              <Link href="/moda-circular">Moda circular</Link>
              <Link href="/como-funciona">Como funciona</Link>
              <Link href="/venda">Venda suas peças</Link>
            </div>
            <div>
              <strong>Informações</strong>
              <Link href="/faq">Perguntas frequentes</Link>
              <Link href="/privacidade">Privacidade</Link>
              <Link href="/termos">Termos de uso</Link>
              <Link href="/devolucoes">Trocas e devoluções</Link>
              <Link href="/consignacao">Política de consignação</Link>
            </div>
          </div>
          <div className="wrap footer-bottom">
            <span>© {new Date().getFullYear()} {siteName} · Brechó premium on-line · Operação em BRL</span>
            <div className="inline">
              <Link href="/privacidade">Privacidade</Link>
              <Link href="/termos">Termos</Link>
            </div>
          </div>
        </footer>
        <BottomNav />
        <WelcomePopup signedIn={actorName !== null} />
      </body>
    </html>
  );
}
