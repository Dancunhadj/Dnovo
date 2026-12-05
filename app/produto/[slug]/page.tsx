import Link from "next/link";
import { notFound } from "next/navigation";
import { Heart, ShoppingBag } from "lucide-react";
import { one, rows } from "../../../lib/db";
import { currentUser } from "../../../lib/auth";
import type { Product } from "../../../lib/shop";
import { brl } from "../../../domain/rules";
import { productAction } from "../../actions";
import { Notice, PieceImage, ProductCard, Status } from "../../ui";
export const dynamic="force-dynamic";
type Params={params:Promise<{slug:string}>;searchParams:Promise<Record<string,string|undefined>>};
export async function generateMetadata({params}:Pick<Params,"params">) {
  const {slug}=await params;
  const item=await one<Product>("SELECT name,description,demo FROM products WHERE slug=$1 AND status<>'withdrawn'",[slug]);
  return {title:item?.name??"Peça indisponível",description:item?.description, ...(item?.demo?{robots:{index:false,follow:false}}:{})};
}
export default async function ProductPage({params,searchParams}:Params) {
  const {slug}=await params;
  const [item,viewer,query]=await Promise.all([one<Product>("SELECT * FROM products WHERE slug=$1 AND status<>'withdrawn'",[slug]),currentUser(),searchParams]);
  if(!item) notFound();
  const [saved,related]=await Promise.all([viewer?one("SELECT 1 FROM favorites WHERE product_id=$1 AND user_id=$2",[item.id,viewer.id]):null,rows<Product>("SELECT * FROM products WHERE category=$1 AND id<>$2 AND status='available' ORDER BY published_at DESC LIMIT 4",[item.category,item.id])]);
  const href="/produto/"+slug;
  return <div className="wrap page"><div className="inline muted"><Link href="/">Início</Link><span>/</span><Link href="/comprar">Comprar</Link><span>/</span>{item.category}</div><Notice query={query}/>
    <div className="detail">{item.image?<a className="detail-photo" href={item.image} aria-label="Abrir fotografia em tamanho maior"><PieceImage src={item.image} name={item.name} priority /></a>:<div className="detail-photo"><PieceImage name={item.name}/></div>}
      <section className="detail-info"><p className="eyebrow">{item.brand}</p><h1>{item.name}</h1><Status value={item.status}/><div className="price">{brl(item.price)} {item.initial_price>item.price&&<><s>{brl(item.initial_price)}</s><small> · {Math.round(100*(item.initial_price-item.price)/item.initial_price)}% menor</small></>}</div><p>{item.description}</p>
      <dl>{[["Categoria",item.category],["Tamanho",item.size],["Cor",item.color],["Material",item.material],["Conservação",item.condition],["Código",item.sku]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||"Não informado"}</dd></div>)}</dl>
      {item.demo&&<p className="muted">Peça demonstrativa · imagem ilustrativa</p>}
      <form action={productAction} className="inline"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="back" value={href}/><button className="button primary" name="action" value="add" disabled={item.status!=="available"}><ShoppingBag size={17}/>Adicionar ao carrinho</button><button className="button" name="action" value={saved?"unfavorite":"favorite"} aria-label={saved?"Remover dos favoritos":"Adicionar aos favoritos"}><Heart size={19} fill={saved?"currentColor":"none"}/></button></form>
      <p className="muted">Entrega informada no checkout · <Link href="/devolucoes">Trocas e devoluções</Link></p></section></div>
      {related.length>0&&<section className="section"><div className="section-head"><h2>Peças relacionadas</h2></div><div className="product-grid">{related.map(p=><ProductCard key={p.id} item={p} back={href}/>)}</div></section>}
  </div>;
}
