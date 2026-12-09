import type { Metadata } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import Link from "next/link";
import { ArrowUpRight, Heart, Search, ShoppingCart, UserRound } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { categoryLinks, siteName } from "./ui";
import "./style.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});
export const metadata:Metadata={
  title:{default:"D Novo | Moda circular, com curadoria",template:"%s | D Novo"},
  description:"Brechó premium online. Peças únicas, selecionadas e inspecionadas pelo D Novo.",
  robots:{index:process.env.DNOVO_DEMO!=="1",follow:process.env.DNOVO_DEMO!=="1"},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="pt-BR" className={`${playfair.variable} ${montserrat.variable}`}><body><a className="skip" href="#conteudo">Ir para conteúdo</a>
    <div className="announcement">MODA PREMIUM COM UM NOVO PROPÓSITO <span>✦</span> BRECHÓ PREMIUM ON-LINE</div>
    <header><div className="header-inner wrap">
      <Link href="/" className="wordmark" aria-label="D Novo, página inicial"><BrandMark size={34}/><span>{siteName}<i>.</i></span></Link>
      <nav aria-label="Categorias" className="main-nav"><Link href="/novidades">Novidades</Link>{categoryLinks.map(([name,slug])=><Link key={slug} href={"/"+slug}>{name}</Link>)}<Link className="green" href="/venda">Venda suas peças <ArrowUpRight size={13}/></Link></nav>
      <div className="utilities"><Link href="/busca" aria-label="Busca"><Search size={19}/></Link><Link href="/favoritos" aria-label="Favoritos"><Heart size={19}/></Link><Link href="/conta" aria-label="Minha conta"><UserRound size={19}/></Link><Link href="/carrinho" aria-label="Carrinho"><ShoppingCart size={19}/></Link></div>
    </div></header>
    <main id="conteudo">{children}</main>
    <footer><div className="wrap footer-grid"><div><Link className="wordmark" href="/"><BrandMark size={34}/><span>{siteName}<i>.</i></span></Link><p>Moda premium com um novo propósito.</p></div><div><strong>Explorar</strong><Link href="/comprar">Comprar</Link><Link href="/marcas">Marcas</Link><Link href="/ofertas">Ofertas</Link></div><div><strong>D Novo</strong><Link href="/sobre">Sobre</Link><Link href="/como-funciona">Como funciona</Link><Link href="/venda">Venda suas peças</Link></div><div><strong>Informações</strong><Link href="/faq">Perguntas frequentes</Link><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos de uso</Link><Link href="/devolucoes">Trocas e devoluções</Link><Link href="/consignacao">Política de consignação</Link></div></div></footer>
  </body></html>;
}
