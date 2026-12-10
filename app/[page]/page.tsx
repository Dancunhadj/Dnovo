import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { currentUser, permitted } from "../../lib/auth";
import { one, rows } from "../../lib/db";
import { balances, type Submission } from "../../lib/workflow";
import { brl, categories, conditions, date } from "../../domain/rules";
import type { Order, Product } from "../../lib/shop";
import { isMercadoPagoConfigured, isPaymentEnabled } from "../../lib/payments/mercadopago";
import { authenticate, checkout, logout, productAction, runPrices, submitPiece, walletAction } from "../actions";
import { Empty, Notice, PageTitle, PieceImage, ProductCard, Status, TextLink } from "../ui";
import { Upload } from "../upload";

const catalog:Record<string,string>={comprar:"Comprar",busca:"Busca",novidades:"Novidades",roupas:"Roupas",bolsas:"Bolsas",calcados:"Calçados",acessorios:"Acessórios",ofertas:"Ofertas",selecoes:"Seleções da curadoria"};
const info:Record<string,[string,string[]]> = {
  "como-funciona":["Como funciona",["Na loja, cada peça tem preço fixo e disponibilidade individual. O D Novo recebe, inspeciona e entrega todas as peças comercializadas.","Para vender, cadastre suas peças com fotos. Nossa equipe avalia e apresenta as opções disponíveis antes do envio. O proprietário arca com o frete de entrada.","Na compra direta, o D Novo adquire a peça após a inspeção e confirmação da negociação. Na consignação, o repasse depende da venda, da entrega e da liberação financeira."]],
  sobre:["Sobre o D Novo",["O D Novo é um brechó premium exclusivamente online. Nossa curadoria seleciona roupas, bolsas, calçados e acessórios de segunda mão.","Cada item é recebido e inspecionado antes de entrar no catálogo."]],
  faq:["Perguntas frequentes",["Quem define o preço? A curadoria do D Novo avalia e precifica cada peça. O preço anunciado ao comprador é fixo.","Quem paga pelo envio de uma peça para avaliação física? O proprietário paga o frete após aceitar a proposta.","Posso retirar uma peça consignada? Sim, quando ela estiver disponível e sem uma venda em andamento. O proprietário paga o frete de retorno."]],
  privacidade:["Política de privacidade",["Modelo em revisão para o ambiente de testes.","Os dados de conta e de endereço dão suporte aos fluxos de compra e venda. Fotos de avaliação ficam restritas à conta e aos operadores autorizados. A inscrição na newsletter é opcional."]],
  termos:["Termos de uso",["Termos demonstrativos, versão sandbox-v1, sujeitos a revisão profissional antes da operação comercial.","As propostas dependem de aceite e inspeção física. O proprietário arca com o frete de entrada e com o retorno decorrente de revisão recusada, conforme os termos aplicáveis."]],
  devolucoes:["Trocas e devoluções",["Modelo em revisão. Os direitos legais do consumidor, incluindo o direito de arrependimento quando aplicável, deverão ser respeitados na operação comercial.","A logística reversa e o reembolso pelo provedor estão pendentes de ativação."]],
  consignacao:["Política de consignação",["Modelo em revisão. A consignação tem prazo indeterminado. A solicitação de retirada depende da disponibilidade da peça. O frete de retorno é pago pelo proprietário, sem taxa adicional de devolução normal.","O preço pode mudar dentro dos limites aceitos. As participações do proprietário e do D Novo acompanham proporcionalmente o preço de venda."]],
};

export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{page:string}>}) {
  const {page}=await params;
  const publicPage=Boolean(catalog[page]||info[page]||["venda","marcas"].includes(page));
  return {title:catalog[page]??info[page]?.[0]??({venda:"Venda suas peças",conta:"Minha conta",admin:"Operação","marcas":"Marcas"} as Record<string,string>)[page]??"D Novo",...(publicPage?{}:{robots:{index:false,follow:false}})};
}
export default async function Page({params,searchParams}:{params:Promise<{page:string}>;searchParams:Promise<Record<string,string|undefined>>}) {
  const [{page},query]=await Promise.all([params,searchParams]);
  if(catalog[page]) return <Catalog page={page} query={query}/>;
  if(info[page]) return <div className="wrap page"><PageTitle kicker="D NOVO" title={info[page][0]}/><div className="prose">{info[page][1].map(p=><p key={p}>{p}</p>)}</div></div>;
  if(page==="marcas") {
    const brands=await rows<{brand:string;total:number}>("SELECT brand,count(*)::int total FROM products WHERE status='available' GROUP BY brand ORDER BY brand");
    return <div className="wrap page"><PageTitle title="Marcas"/><div className="category-grid">{brands.map(b=><Link key={b.brand} href={"/comprar?marca="+encodeURIComponent(b.brand)}>{b.brand} · {b.total}</Link>)}</div></div>;
  }
  if(page==="venda") return <div className="wrap page"><PageTitle kicker="VENDA SUAS PEÇAS" title="Seu acervo pode ganhar uma nova história."><p>Cadastre suas peças para receber uma proposta de compra direta ou consignação. A proposta vem antes do envio.</p></PageTitle><div className="metrics">{[["Cadastre","Envie fotos, medidas e informações sobre a conservação."],["Escolha","Veja os valores e escolha entre as modalidades disponíveis."],["Envie","Após o aceite, envie a peça para inspeção física. O frete de entrada é do proprietário."]].map(([title,description])=><div className="panel" key={title}><h3>{title}</h3><p>{description}</p></div>)}</div><Link className="button primary" href="/cadastrar-peca">Cadastrar uma peça</Link></div>;
  if(page==="login"||page==="cadastro") {
    const register=page==="cadastro";
    return <div className="wrap page"><PageTitle kicker="MINHA CONTA" title={register?"Criar conta":"Entrar"}/><div className="narrow"><Notice query={query}/><form className="panel stack" action={authenticate}><input type="hidden" name="mode" value={register?"register":"login"}/>
      {register&&<label>Seu nome<input name="name" autoComplete="name" required minLength={2}/></label>}
      <label>E-mail<input name="email" type="email" autoComplete="email" required/></label><label>Senha<input name="password" type="password" autoComplete={register?"new-password":"current-password"} minLength={register?12:undefined} required/></label>
      <button className="button primary">{register?"Criar minha conta":"Entrar"}</button>
      <TextLink href={register?"/login":"/cadastro"}>{register?"Já tenho conta":"Criar uma conta"}</TextLink></form>
      {process.env.DNOVO_DEMO==="1"&&<details><summary>Contas demonstrativas</summary><p>cliente@demo.dnovo.test, comprador@demo.dnovo.test ou admin@demo.dnovo.test</p><p>Senha de demonstração <code>DnovoLocal2026!</code></p></details>}</div></div>;
  }
  const authenticatedPages=["conta","admin","cadastrar-peca","favoritos","carrinho","checkout","carteira"];
  if(!authenticatedPages.includes(page)) notFound();
  const actor=await currentUser();
  if(!actor) redirect("/login");
  if(page==="cadastrar-peca") return <div className="wrap page"><PageTitle kicker="VENDA SUAS PEÇAS" title="Cadastrar uma peça"><p>Inclua fotos da frente, verso, etiquetas e eventuais defeitos.</p></PageTitle><Notice query={query}/>
    <form action={submitPiece} className="panel fields narrow"><label>Nome da peça<input name="name" required/></label>
    <label>Categoria<select name="category">{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    {[["subcategory","Subcategoria",false],["brand","Marca",true],["size","Tamanho",true],["color","Cor",true],["material","Material",true],["usage","Tempo de uso",false],["documents","Etiquetas, embalagem e documentos",false]].map(([name,label,required])=><label key={String(name)}>{label}<input name={String(name)} required={Boolean(required)} placeholder={required?"Informe ou escreva “Não sei”":undefined}/></label>)}
    <label>Estado de conservação<select name="condition">{conditions.map(c=><option key={c}>{c}</option>)}</select></label>
    <label className="span-2">Descrição<textarea name="description" required minLength={4}/></label><label className="span-2">Defeitos ou sinais de uso<textarea name="defects"/></label><Upload/>
    <button className="button primary span-2">Enviar para avaliação</button></form></div>;
  if(["favoritos","carrinho","checkout"].includes(page)) {
    const saved=page==="favoritos";
    const products=await rows<Product>(`SELECT p.* FROM products p JOIN ${saved?"favorites":"cart"} c ON p.id=c.product_id WHERE c.user_id=$1 ORDER BY p.name`,[actor.id]);
    const subtotal=products.reduce((sum,p)=>sum+p.price,0);
    const mpActive=isMercadoPagoConfigured();
    const paymentEnabled=isPaymentEnabled();
    return <div className="wrap page"><PageTitle title={saved?"Favoritos":page==="checkout"?"Finalizar pedido":"Carrinho"}/><Notice query={query}/>
      {!products.length?<><Empty>{saved?"Você ainda não favoritou peças.":"Seu carrinho está vazio."}</Empty><TextLink href="/comprar">Explorar o acervo</TextLink></>:saved?<div className="product-grid">{products.map(item=><ProductCard item={item} key={item.id} saved back="/favoritos"/>)}</div>:
      <div className="split">
        <section className="panel"><h3>Peças selecionadas</h3>{products.map(p=><div className="row" key={p.id}><div className="thumb"><PieceImage src={p.image} name={p.name}/></div><div className="grow"><Link href={"/produto/"+p.slug}>{p.name}</Link><br/><small>{brl(p.price)}</small>{p.status!=="available"&&<Status value={p.status}/>}</div>{page==="carrinho"&&<form action={productAction}><input type="hidden" name="id" value={p.id}/><input type="hidden" name="back" value="/carrinho"/><button className="button" name="action" value="remove">Remover</button></form>}</div>)}
        <div className="row"><span>Subtotal</span><strong>{brl(subtotal)}</strong></div>{paymentEnabled&&<div className="row"><span>{mpActive?"Frete fixo":"Frete demonstrativo"}</span><strong>{brl(2490)}</strong></div>}
        {page==="carrinho"&&<Link className="button primary" href="/checkout">Continuar para checkout</Link>}</section>
        {page==="checkout"&&(paymentEnabled?<form action={checkout} className="panel fields"><h3 className="span-2">Entrega</h3><label>Destinatário<input name="recipient" autoComplete="name" required/></label><label>CEP<input name="postal" autoComplete="postal-code" required pattern="[0-9]{5}-?[0-9]{3}"/></label><label className="span-2">Endereço completo<input name="street" autoComplete="street-address" required/></label><label>Cidade<input name="city" autoComplete="address-level2" required/></label><label>UF<input name="region" autoComplete="address-level1" required minLength={2} maxLength={2}/></label><label className="span-2"><input type="checkbox" name="credits"/>Aplicar saldo e créditos elegíveis</label><label className="span-2"><input type="checkbox" name="terms" required/>Aceito os <Link href="/termos">{mpActive?"termos de compra":"termos sandbox-v1"}</Link></label><p className="span-2 muted">{mpActive?"Pagamento seguro via Mercado Pago (Pix ou Cartão de crédito).":"Pagamento Pix simulado. Nenhuma cobrança real será efetuada."}</p><button className="button primary span-2">Reservar e revisar pagamento</button></form>:<Empty>Checkout indisponível até a ativação do provedor.</Empty>)}
      </div>}</div>;
  }
  if(page==="carteira") {
    const wallet=await balances(actor.id);
    return <div className="wrap page"><PageTitle title="Minha carteira"/>{process.env.DNOVO_PAYMENT_SANDBOX==="1"&&<TextLink href="/saques">Meus saques</TextLink>}<Notice query={query}/><div className="metrics">{[["Saldo financeiro","financial"],["Valores pendentes","pending"],["Crédito convertido","principal"],["Bônus promocional","promo"],["Reservado para compras","reserved"],["Reservado para saques","withdrawal_reserved"]].map(([label,key])=><div className="panel" key={key}>{label}<strong>{brl(wallet[key]??0)}</strong></div>)}</div><form className="panel stack narrow" action={walletAction}><h3>Converter saldo em crédito</h3><label>Valor (R$)<input type="text" inputMode="decimal" name="amount" placeholder="100,00" required/></label><button className="button primary" disabled={(wallet.financial??0)<100}>Confirmar conversão</button></form></div>;
  }
  if(page==="admin") {
    if(actor.role==="cliente") notFound();
    const canPieces=["review","receive","inspect","publish"].some(p=>permitted(actor,p));
    const canOrders=["orders","ship","finance"].some(p=>permitted(actor,p));
    const [pieces,orders,stats]=await Promise.all([
      canPieces?rows<Submission>("SELECT id,status,name,brand FROM submissions ORDER BY created_at DESC LIMIT 100"):[],
      canOrders?rows<Order>("SELECT id,status,subtotal,created_at FROM orders ORDER BY created_at DESC LIMIT 100"):[],
      one<{own:number;consigned:number;sold:number}>(`SELECT count(*) FILTER(WHERE mode='own' AND status='available')::int own,count(*) FILTER(WHERE mode='consigned' AND status='available')::int consigned,count(*) FILTER(WHERE status='sold')::int sold FROM products`),
    ]);
    return <div className="wrap page"><PageTitle kicker="OPERAÇÃO" title="Painel administrativo"/><Notice query={query}/><div className="account-layout"><nav className="side" aria-label="Operação">{canPieces&&<a href="#avaliacoes">Aquisição e estoque</a>}{canOrders&&<a href="#pedidos">Pedidos e repasses</a>}{permitted(actor,"pricing")&&<Link href="/admin/liquidacoes">Liquidações</Link>}{permitted(actor,"finance")&&<Link href="/admin/saques">Saques</Link>}{permitted(actor,"settings")&&<Link href="/admin/configuracoes">Configurações comerciais</Link>}<Link href="/conta">Minha conta</Link></nav><div>
      <div className="metrics">{[["Estoque próprio",stats.own],["Consignado",stats.consigned],["Peças vendidas",stats.sold]].map(([name,value])=><div className="panel" key={name}>{name}<strong>{value}</strong></div>)}</div>
      {permitted(actor,"pricing")&&<form action={runPrices}><button className="button">Executar curva de preços</button></form>}
      {canPieces&&<section className="panel" id="avaliacoes"><h3>Aquisição e estoque</h3>{pieces.length?pieces.map(p=><div className="row" key={p.id}><Link href={"/pecas/"+p.id}>{p.name} · {p.brand}</Link><Status value={p.status}/></div>):<Empty>Nenhuma peça em avaliação.</Empty>}</section>}
      {canOrders&&<section className="panel" id="pedidos"><h3>Pedidos e repasses</h3>{orders.length?orders.map(o=><div className="row" key={o.id}><Link href={"/pedidos/"+o.id}>#{o.id.slice(0,8)} · {date(o.created_at)} · {brl(o.subtotal)}</Link><Status value={o.status}/></div>):<Empty>Nenhum pedido registrado.</Empty>}</section>}
    </div></div></div>;
  }
  const [pieces,orders,wallet]=await Promise.all([rows<Submission>("SELECT id,name,status,brand FROM submissions WHERE owner_id=$1 ORDER BY created_at DESC",[actor.id]),rows<Order>("SELECT id,status,subtotal,created_at FROM orders WHERE user_id=$1 ORDER BY created_at DESC",[actor.id]),balances(actor.id)]);
  return <div className="wrap page"><PageTitle kicker="MINHA CONTA" title={"Olá, "+actor.name.split(" ")[0]}><p>Acompanhe suas peças, pedidos e valores.</p></PageTitle><div className="account-layout">
    <nav className="side" aria-label="Minha conta"><a href="#pecas">Minhas peças</a><a href="#compras">Minhas compras</a><Link href="/cadastrar-peca">Cadastrar peça</Link><Link href="/envios">Meus envios</Link><Link href="/liquidacoes">Autorizações de liquidação</Link><Link href="/carteira">Minha carteira</Link><Link href="/favoritos">Favoritos</Link>{actor.role!=="cliente"&&<Link href="/admin">Painel administrativo</Link>}<form action={logout}><button className="button">Sair</button></form></nav>
    <div><div className="metrics">{[["Peças cadastradas",pieces.length],["Saldo disponível",brl(wallet.financial??0)],["Valores pendentes",brl(wallet.pending??0)]].map(([name,value])=><div className="panel" key={name}>{name}<strong>{value}</strong></div>)}</div>
    <section id="pecas" className="panel"><h3>Minhas peças</h3>{pieces.length?pieces.map(p=><div className="row" key={p.id}><Link href={"/pecas/"+p.id}>{p.name}</Link><Status value={p.status}/></div>):<Empty>Você ainda não cadastrou peças.</Empty>}</section>
    <section id="compras" className="panel"><h3>Minhas compras</h3>{orders.length?orders.map(o=><div className="row" key={o.id}><Link href={"/pedidos/"+o.id}>#{o.id.slice(0,8)} · {date(o.created_at)} · {brl(o.subtotal)}</Link><Status value={o.status}/></div>):<Empty>Nenhum pedido realizado.</Empty>}</section></div></div></div>;
}
async function Catalog({page,query}:{page:string;query:Record<string,string|undefined>}) {
  const category=catalog[page]&&categories.find(c=>c===catalog[page])||query.categoria||"";
  const term=(query.q??"").slice(0,100);
  const sort=query.ordem??"recentes";
  const ordering=sort==="menor"?"price ASC":sort==="maior"?"price DESC":sort==="desconto"?"(initial_price-price)::numeric/initial_price DESC":"published_at DESC";
  const current=Math.min(1000,Math.max(1,Math.floor(Number(query.pagina)||1)));
  const products=await rows<Product>(`SELECT * FROM products WHERE status='available' AND ($1='' OR category=$1) AND ($2='' OR name ILIKE '%'||$2||'%' OR brand ILIKE '%'||$2||'%' OR description ILIKE '%'||$2||'%')
      AND ($3='' OR brand=$3) AND ($4='' OR condition=$4) AND ($5='' OR size ILIKE $5) AND ($6='' OR color ILIKE $6) AND ($7='' OR material ILIKE $7)
      AND (NOT $8::boolean OR price<initial_price) AND (NOT $9::boolean OR featured)
      AND ($10::integer=0 OR price >= $10) AND ($11::integer=0 OR price <= $11)
      ORDER BY ${ordering},id LIMIT 13 OFFSET $12`,
    [category,term,query.marca??"",query.estado??"",query.tamanho??"",query.cor??"",query.material??"",page==="ofertas",page==="selecoes",priceFilter(query.min),priceFilter(query.max),(current-1)*12]);
  const link=(n:number)=>"/"+page+"?"+new URLSearchParams({...Object.fromEntries(Object.entries(query).filter((entry):entry is [string,string]=>typeof entry[1]==="string")) ,pagina:String(n)});
  return <div className="wrap page"><PageTitle kicker="O ACERVO" title={catalog[page]}><p>Explore peças selecionadas e inspecionadas pela curadoria D Novo.</p></PageTitle><Notice query={query}/>
    <form className="filters"><label>Busca<input name="q" type="search" defaultValue={term} placeholder="Peça ou marca"/></label>
      <label>Categoria<select name="categoria" defaultValue={category}><option value="">Todas</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Conservação<select name="estado" defaultValue={query.estado??""}><option value="">Todos os estados</option>{conditions.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Marca<input name="marca" defaultValue={query.marca}/></label><label>Ordenar<select name="ordem" defaultValue={sort}><option value="recentes">Mais recentes</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option><option value="desconto">Maior desconto</option></select></label><button className="button primary">Filtrar</button>
      {[["tamanho","Tamanho"],["cor","Cor"],["material","Material"],["min","Preço mínimo em R$"],["max","Preço máximo em R$"]].map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={query[key]} type={["min","max"].includes(key)?"number":"text"} min={0}/></label>)}</form>
    {products.some(p=>p.demo)&&<p className="muted demo-note">Acervo demonstrativo · imagens ilustrativas</p>}
    {products.length?<div className="product-grid">{products.slice(0,12).map(item=><ProductCard key={item.id} item={item} back={"/"+page}/>)}</div>:<Empty>Nenhuma peça corresponde aos filtros.</Empty>}
    {(current>1||products.length>12)&&<div className="inline pager">{current>1&&<Link className="button" href={link(current-1)}>Anterior</Link>}<span>Página {current}</span>{products.length>12&&<Link className="button" href={link(current+1)}>Próxima</Link>}</div>}
  </div>;
}
function priceFilter(input?:string) {const price=Number(input??0);return Number.isFinite(price)&&price>0?Math.min(100000000,Math.round(price*100)):0;}
