import type { MetadataRoute } from "next";
export default function robots():MetadataRoute.Robots {
 const url=process.env.DNOVO_SITE_URL;
 return {rules:{userAgent:"*",disallow:process.env.DNOVO_DEMO==="1"?"/":["/admin","/conta","/pecas","/pedidos","/envios","/api","/checkout","/carteira","/saques","/liquidacoes","/carrinho","/favoritos","/cadastrar-peca","/login","/cadastro"]},...(url?{sitemap:new URL("/sitemap.xml",url).href}:{})};
}
