import type { MetadataRoute } from "next";
import { rows } from "../lib/db";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap> {
 const site=process.env.DNOVO_SITE_URL;
 if(!site||process.env.DNOVO_DEMO==="1") return [];
 const items=await rows<{slug:string}>("SELECT slug FROM products WHERE NOT demo AND status IN ('available','reserved')");
 return ["/","/comprar","/novidades","/roupas","/bolsas","/calcados","/acessorios","/venda","/sobre","/moda-circular",...items.map(p=>"/produto/"+p.slug)].map(path=>({url:new URL(path,site).href}));
}
