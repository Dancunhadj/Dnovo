import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Heart, Search, ShoppingCart, UserRound } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { categoryLinks, siteName } from "./ui";
import "./style.css";
export const metadata:Metadata={
  title:{default:"D Novo | Moda circular, com curadoria",template:"%s | D Novo"},
  description:"Brechó premium online. Peças únicas, selecionadas e inspecionadas pelo D Novo.",
  robots:{index:process.env.DNOVO_DEMO!=="1",follow:process.env.DNOVO_DEMO!=="1"},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="pt-BR"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&display=swap"/></head><body><a className="skip" href="#conteudo">Ir para conteúdo</a>
    <div className="announcement">MODA PREMIUM COM UM NOVO PROPÓSITO <span>•</span> BRECHÓ PREMIUM ON-LINE</div>
    <header><div className="header-inner wrap">
      <Link href="/" className="wordmark" aria-label="D Novo, página inicial"><BrandMark size={34}/><span>{siteName}<i>.</i></span></Link>
      <nav aria-label="Categorias" className="main-nav"><Link href="/novidades">Novidades</Link>{categoryLinks.map(([name,slug])=><Link key={slug} href={"/"+slug}>{name}</Link>)}<Link className="green" href="/venda">Venda suas peças <ArrowUpRight size={13}/></Link></nav>
      <div className="utilities"><Link href="/busca" aria-label="Busca"><Search size={19}/></Link><Link href="/favoritos" aria-label="Favoritos"><Heart size={19}/></Link><Link href="/conta" aria-label="Minha conta"><UserRound size={19}/></Link><Link href="/carrinho" aria-label="Carrinho"><ShoppingCart size={19}/></Link></div>
    </div></header>
    <main id="conteudo">{children}</main>
    <footer><div className="wrap footer-grid"><div><Link className="wordmark" href="/"><BrandMark size={34}/><span>{siteName}<i>.</i></span></Link><p>Brechó premium online. Moda circular com curadoria presencial e transparência.</p></div><div><strong>Explorar</strong><Link href="/comprar">Comprar</Link><Link href="/marcas">Marcas</Link><Link href="/ofertas">Ofertas</Link></div><div><strong>D Novo</strong><Link href="/sobre">Sobre</Link><Link href="/como-funciona">Como funciona</Link><Link href="/venda">Venda suas peças</Link></div><div><strong>Informações</strong><Link href="/faq">Perguntas frequentes</Link><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos de uso</Link><Link href="/devolucoes">Trocas e devoluções</Link><Link href="/consignacao">Política de consignação</Link></div></div></footer>
  </body></html>;
}
