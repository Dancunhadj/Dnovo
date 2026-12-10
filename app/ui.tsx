import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Heart, PackageOpen } from "lucide-react";
import { productAction } from "./actions";
import { brl, statusNames } from "../domain/rules";
import type { Product } from "../lib/shop";
import type { ReactNode } from "react";

export const siteName=process.env.DNOVO_BRAND_NAME||"D Novo";
export const slogan=process.env.DNOVO_SLOGAN||"O extraordinário merece uma nova história.";
export const categoryLinks=[["Roupas","roupas"],["Bolsas","bolsas"],["Calçados","calcados"],["Acessórios","acessorios"]];
export function Notice({query}:{query:Record<string,string|undefined>}) {
  return <>{query.erro&&<p className="notice error" role="alert">{query.erro}</p>}{query.ok&&<p className="notice" role="status">{query.ok}</p>}</>;
}
export function PageTitle({kicker,title,children}:{kicker?:string;title:string;children?:ReactNode}) {
  return <div className="page-title">{kicker&&<p className="eyebrow">{kicker}</p>}<h1>{title}</h1>{children}</div>;
}
export function Empty({children}:{children:ReactNode}) { return <div className="empty"><PackageOpen size={28}/><p>{children}</p></div>; }
export function PieceImage({src,name,priority=false}:{src?:string|null;name:string;priority?:boolean}) {
  return src?<Image src={src} alt={name} fill sizes="(max-width: 650px) 50vw, 33vw" priority={priority} unoptimized={src.startsWith("/api/")}/>:<div className="placeholder"><PackageOpen size={29}/><span>Sem fotografia</span></div>;
}
export function ProductCard({item,back="/comprar",saved=false}:{item:Product;back?:string;saved?:boolean}) {
  const badge = item.status === "available" ? item.condition : (statusNames[item.status] ?? item.status);
  return <article className="product-card"><div className="product-photo"><Link href={"/produto/"+item.slug} aria-label={item.name}><PieceImage src={item.image} name={item.name}/></Link>
    {badge&&<span className="product-badge">{badge}</span>}
    <form action={productAction} className="heart"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="back" value={back}/><button name="action" value={saved?"unfavorite":"favorite"} aria-label={saved?"Remover dos favoritos":"Adicionar aos favoritos"}><Heart size={17} fill={saved?"currentColor":"none"}/></button></form>
  </div><Link className="product-info" href={"/produto/"+item.slug}><span className="product-brand">{item.brand}</span><p>{item.name}</p><small>{item.condition} · {item.size}</small><div className="price">{brl(item.price)} {item.initial_price>item.price&&<s>{brl(item.initial_price)}</s>}</div></Link></article>;
}
export function TextLink({href,children}:{href:string;children:ReactNode}) { return <Link className="text-link" href={href}>{children}<ArrowRight size={15}/></Link>; }
const statusTone:Record<string,string> = {approved:"status-approved",rejected:"status-rejected",divergence:"status-divergence"};
export function Status({value}:{value:string}) { return <span className={statusTone[value] ? `status ${statusTone[value]}` : "status"}>{statusNames[value]??value}</span>; }
