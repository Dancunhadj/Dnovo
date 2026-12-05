import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ScanLine, Sparkles, RotateCw } from "lucide-react";
import { rows } from "../lib/db";
import type { Product } from "../lib/shop";
import { subscribe } from "./actions";
import { categoryLinks, Notice, ProductCard, slogan, TextLink } from "./ui";
export const dynamic="force-dynamic";
export default async function Home({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  const [products,query,brands]=await Promise.all([
    rows<Product>("SELECT * FROM products WHERE status='available' ORDER BY featured DESC,published_at DESC LIMIT 4"),
    searchParams, rows<{brand:string}>("SELECT DISTINCT brand FROM products WHERE status='available' ORDER BY brand LIMIT 10")
  ]);
  return <>
    <section className="hero">
      <Image src="/images/editorial.webp" className="hero-image" alt="Editorial de moda circular com trench coat e bolsa de couro" fill priority sizes="100vw"/>
      <div className="hero-veil"/><div className="wrap hero-content"><p className="eyebrow"><span className="rule"/> BRECHÓ PREMIUM ONLINE</p>
        <h1>{slogan==="O extraordinário merece uma nova história."?<>O extraordinário<br/>merece uma <em>nova história.</em></>:slogan}</h1>
        <p className="hero-copy">Peças únicas, escolhidas com cuidado.<br/>Estilo que atravessa o tempo.</p>
        <div className="hero-links"><Link className="button primary" href="/comprar">Explorar a loja <ArrowRight size={17}/></Link><TextLink href="/venda">Vender minhas peças</TextLink></div>
      </div>
    </section>
    <div className="proof"><div className="wrap proof-inner"><span><Sparkles/> Curadoria D Novo</span><span><ScanLine/> Peças inspecionadas</span><span><RotateCw/> Moda circular</span></div></div>
    <section className="wrap section"><Notice query={query}/><div className="section-head"><div><p className="eyebrow">RECÉM-CHEGADAS</p><h2>Novidades da curadoria</h2></div><TextLink href="/novidades">Ver todas as novidades</TextLink></div>
      {products.length?<div className="product-grid">{products.map(item=><ProductCard key={item.id} item={item} back="/"/>)}</div>:<p>Nenhuma peça disponível no momento.</p>}
      {products.some(p=>p.demo)&&<p className="muted demo-note">Acervo demonstrativo · imagens ilustrativas</p>}
    </section>
    <section className="wrap section categories"><div className="section-head"><h2>Encontre sua próxima peça</h2></div><div className="category-grid">{categoryLinks.map(([name,slug])=><Link href={"/"+slug} key={slug}>{name}<ArrowRight size={20}/></Link>)}</div></section>
    <section className="seller"><div className="wrap split"><div><p className="eyebrow">COMPRE OU CONSIGNE CONOSCO</p><h2>Abra espaço para novas histórias.</h2></div><div><p>Envie fotos das suas peças para avaliação. Apresentamos as opções de compra direta e consignação antes que você envie qualquer peça.</p><Link className="button primary" href="/venda">Enviar minhas peças <ArrowRight size={17}/></Link></div></div></section>
    {brands.length>0&&<section className="wrap section"><div className="section-head"><h2>Marcas no acervo</h2><TextLink href="/marcas">Ver marcas</TextLink></div><div className="chips">{brands.map(b=><Link className="status" key={b.brand} href={"/comprar?marca="+encodeURIComponent(b.brand)}>{b.brand}</Link>)}</div></section>}
    <section className="wrap section split"><div><p className="eyebrow">NEWSLETTER</p><h2>Por dentro do acervo</h2><p>Receba novidades da curadoria por e-mail.</p></div><form action={subscribe} className="newsletter"><label htmlFor="newsletter">Seu e-mail</label><div><input id="newsletter" name="email" type="email" required placeholder="voce@exemplo.com"/><button className="button primary">Inscrever-se</button></div></form></section>
  </>;
}
