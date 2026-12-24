import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { currentUser, permitted } from "../../lib/auth";
import { one, rows } from "../../lib/db";
import { commercial, balances, type Submission } from "../../lib/workflow";
import {
  brl,
  calculateOrderCashback,
  calculatePieceCoins,
  centsToCoins,
  conditions,
  date,
  dnovoCoinFromPrice,
  formatCoins,
  ageGroups,
  genders,
} from "../../domain/rules";
import { formatBpsPercent } from "../../lib/money";
import { CART_HOLD_MINUTES, NOT_IN_CART_HOLD_SQL, hideDemoSql, OWNER_STATUS_SQL, PRODUCT_SELECT, SHOPPABLE_SQL, STAFF_STATUS_SQL, releaseExpiredReservations, renewCartHolds, type Order, type Product } from "../../lib/shop";
import { brandLogoVersions } from "../../lib/brands";
import { getCatalog } from "../../lib/catalog";
import { BrandLogo } from "../brand-logo";
import { isMercadoPagoConfigured, isPaymentEnabled } from "../../lib/payments/mercadopago";
import { authenticate, changePassword, checkout, logout, productAction, requestPasswordReset, resetPassword, runPrices, saveProfile, submitPiece, walletAction } from "../actions";
import { ProfileFields } from "../profile-fields";
import { CheckoutShipping, SellerShippingCalculator } from "../shipping-calculator";
import { readProfile } from "../../domain/customer";
import { categoryLinks, Empty, Notice, PageTitle, PieceImage, ProductCard, Status, TextLink } from "../ui";
import { CartTimer } from "../cart-timer";
import { PasswordInput } from "../password-input";
import { SubmitButton } from "../submit-button";
import { PieceWizard } from "../piece-wizard";
import { ReturnPolicy } from "../return-policy";
import { listPurchases, openReturns } from "../../lib/returns";
import { exchangeUntil, returnKindNames } from "../../domain/returns";
import { FiltersToggle } from "../filters-toggle";
import { SortSelect } from "../sort-select";
import { Bell, X } from "lucide-react";
import { pendingCommissions } from "../../lib/commissions";

const catalog:Record<string,string>={comprar:"Comprar",busca:"Busca",novidades:"Novidades",roupas:"Roupas",bolsas:"Bolsas",calcados:"Calçados",acessorios:"Acessórios",ofertas:"Ofertas",selecoes:"Seleções da curadoria"};
const info:Record<string,[string,string[]]> = {
  "como-funciona":["Como funciona",["Na loja, cada peça tem preço fixo e disponibilidade individual. O D Novo recebe, inspeciona e entrega todas as peças comercializadas.","Para vender, cadastre suas peças com fotos. Nossa equipe avalia e apresenta as opções disponíveis antes do envio. O envio da peça até o D Novo é por conta de quem vende.","Na compra direta, o D Novo adquire a peça após a inspeção e confirmação da negociação. Na consignação, o repasse depende da venda, da entrega e da liberação financeira.","Para manter o acervo em movimento, peças anunciadas seguem uma curva progressiva de desconto calculada sobre o preço inicial conforme o tempo de exposição no site, sempre respeitando o preço mínimo autorizado em contrato."]],
  sobre:["Sobre o D Novo",["Antes de amar brechós, eu já amava reinventar roupas.", "A D Novo nasceu de um sonho de infância da Dani Ortiz, uma mulher inquieta, curiosa, criativa, apaixonada por estética, por boas histórias, por pessoas e pelas infinitas possibilidades de reinvenção que a vida nos oferece.", "E é ela quem conta essa história.", "Minhas primeiras experiências com a moda aconteceram no guarda-roupa da minha avó paterna, Ruth. Desde muito pequena, eu era apaixonada pelos seus xales, lenços, botas e sapatos de salto.", "Eu ganhava tecidos coloridos, inventava modelos e a vovó Ruth, com sua máquina de costura e uma boa dose de paciência, fazia o possível para transformar minhas maluquices em realidade.", "Tive uma verdadeira obsessão por noivas. Desenhei incontáveis vestidos de casamento até os meus 17 anos. Comprar tecidos e mandar fazer roupas sempre esteve entre os meus maiores prazeres.", "Tive uma vizinha, a Fátima, e uma costureira na minha rua, a Neide, que embarcaram nas minhas invenções. Mulheres que acolheram minha criatividade e se empenharam em materializar exatamente aquilo que eu imaginava.", "Passei incontáveis noites em claro desenhando roupas, criando padrões de estampas ou tentando descobrir quantas combinações diferentes conseguiria montar com uma única peça.", "Minha mãe tinha acessórios maravilhosos, com toda aquela estética rock dos anos 80, dos quais eu me apropriava sem cerimônia para combinar com os vestidos da vovó Ruth, mais românticos, no estilo tea dress. Antes mesmo de conhecer os conceitos de moda, eu já me divertia misturando décadas, estilos e referências.", "Um dos meus primeiros sonhos foi ser estilista. E não era simplesmente porque eu queria ter muitas roupas. Eu queria que as pessoas usassem as roupas que eu determinasse!", "Sempre dei palpites — muitas vezes nada solicitados — nas roupas das minhas amigas, do meu irmão, dos meus namorados e da minha avó. Aliás, se você me der um pingo de abertura, até hoje sou capaz de ir à sua casa, abrir seu guarda-roupa e fazer de você a minha boneca particular, pelo simples prazer de te ver linda.", "Também tive outras profissões dos sonhos.", "Quis ser a Xuxa, porque queria ser rainha. Quis ser professora, e meus avós eram meus alunos. Quis trabalhar com meu pai, então pegava um telefone e um caderno, fingia falar inglês e fazia anotações importantíssimas sobre absolutamente nada.", "Aos 17 anos, realizei um desses sonhos: comecei a trabalhar como professora de inglês.", "E foi justamente no caminho para a escola que descobri um universo que me acompanharia pelo resto da vida.", "Um dia, abriu um brechó.", "Era uma portinha simpática, com um banco na frente e uma pequena vitrine que exibia looks diferentes quase todos os dias. Combinações intrigantes, que despertavam minha curiosidade e me faziam querer parar para observar.", "Naquela época, frequentar brechós estava longe de ser tendência. O consumo de roupas de segunda mão era cercado de preconceitos e, de certa forma, marginalizado.", "Mas eu entrei.", "A proprietária era uma ex-aeromoça, mãe de uma menina com paralisia cerebral. O marido havia ido embora e, sem ter com quem deixar a filha, ela encontrou no brechó uma possibilidade de trabalhar e cuidar dela.", "Comecei a comprar minhas roupas ali. Depois, comecei a pesquisar outros brechós, frequentar feiras, explorar revistas de moda e descobrir um universo de possibilidades.", "Nunca tive um pingo de preconceito ou vergonha de usar roupas de segunda mão. Muito pelo contrário.", "O brechó me proporcionava algo que as lojas convencionais dificilmente conseguiam oferecer: a possibilidade de encontrar peças inesperadas, misturar épocas, experimentar estilos e construir uma identidade visual que fosse verdadeiramente minha.", "Além disso, a democratização do acesso à moda e a sustentabilidade que esse modelo de consumo proporciona são características absolutamente apaixonantes.", "Quando morei no Reino Unido, um dos meus passatempos favoritos era frequentar as charity shops, lojas beneficentes de artigos de segunda mão.", "Eu amava garimpar. Entrar sem saber o que encontraria, descobrir peças especiais, reconhecer a qualidade de um tecido, imaginar novas combinações e enxergar possibilidades onde outras pessoas talvez enxergassem apenas uma roupa usada.", "Era uma verdadeira caça ao tesouro.", "E a vida foi acontecendo.", "Trabalhei com meu pai, construí uma carreira no mercado de energia solar e, de certa forma, até realizei meu sonho de ser rainha: virei rainha de grupo de WhatsApp de energia solar. Não era exatamente o reino da Xuxa, mas estava valendo!", "Ao longo dos anos, meu peso oscilou, meu corpo mudou, meus interesses se transformaram e eu me reinventei inúmeras vezes.", "Tive várias identidades. Aliás, ainda tenho.", "Cada uma delas atende a uma finalidade, a um propósito e a uma intenção específica. Existe a empresária, a mãe, a mulher romântica, a mulher ousada, a executiva, a menina criativa e tantas outras que convivem perfeitamente dentro de mim.", "Nunca entendi por que precisaria escolher apenas uma.", "E, diante de tantas mudanças, a moda circular me acompanhou, me acolheu, me permitiu experimentar e nunca deixou de me fascinar.", "Porque, para mim, vestir-se também é uma forma de explorar quem somos, quem queremos ser e quem temos vontade de ser naquele dia.", "Depois de 12 anos no mercado de energia solar, entendi que era um bom momento para me dar a oportunidade de realizar mais um sonho de infância.", "Queria voltar a fazer coisas de menina enquanto continuava gerando energia limpa.", "Queria brincar de roupa, criar combinações, garimpar, reinventar e compartilhar com outras pessoas um prazer que sempre foi tão meu.", "Eu só não sabia exatamente como transformar tudo isso em um negócio.", "Passei o ano frequentando brechós, conhecendo seus proprietários, ouvindo histórias, observando, aprendendo e tentando entender melhor esse universo que, embora sempre tivesse feito parte da minha vida, eu agora desejava conhecer sob uma nova perspectiva.", "E eu acredito que o Universo sempre favorece os inquietos e os corajosos.", "Foi então que a vida me trouxe o Daniel, um namorado maravilhoso, que também é um grande amigo de muitos anos. Alguém que voltou à minha vida, ouviu minhas ideias, acolheu minhas maluquices e escolheu me apoiar e acreditar nesse sonho.", "Curiosamente, assim como a vovó Ruth, a Fátima e a Neide fizeram tantos anos atrás.", "E aqui estamos.", "Começando um negócio novo, com roupas do passado e um namorado novo que também voltou do passado.", "Parece que a circularidade sempre esteve presente na minha vida, e não apenas no meu guarda-roupa.", "A D Novo nasce desse encontro entre passado e futuro, entre memória e criatividade, entre sustentabilidade e liberdade de expressão.", "Nasce da vontade de mostrar que não precisamos consumir tudo novo para viver algo novo. Que uma roupa pode atravessar décadas, pertencer a diferentes pessoas e carregar inúmeras histórias sem perder seu valor.", "Que podemos mudar de corpo, de estilo, de profissão, de sonhos e de identidade quantas vezes quisermos.", "Que recomeçar não significa descartar tudo o que veio antes.", "E que algumas das melhores coisas da vida não precisam ser novas.", "Só precisam acontecer D Novo.", "Danielle Ortiz"]],
  faq:["Perguntas frequentes",["Quem define o preço? A curadoria do D Novo avalia e precifica cada peça. O preço anunciado ao comprador é fixo.","Quem paga pelo envio de uma peça para avaliação física? Quem vende. Depois de aceitar a proposta, você paga o frete até o D Novo no site, imprime a etiqueta e posta a caixa. Na página Venda suas peças dá para calcular o frete pelo seu CEP.","Posso retirar uma peça consignada? Sim, quando ela estiver disponível e sem uma venda em andamento. O proprietário paga o frete de retorno."]],
  privacidade:["Política de privacidade",["Modelo em revisão para o ambiente de testes.","Os dados de conta e de endereço dão suporte aos fluxos de compra e venda. Fotos de avaliação ficam restritas à conta e aos operadores autorizados. A inscrição na newsletter é opcional."]],
  termos:["Termos de uso",["Termos demonstrativos, versão sandbox-v1, sujeitos a revisão profissional antes da operação comercial.","As propostas dependem de aceite e inspeção física. O proprietário arca com o frete de entrada e com o retorno decorrente de revisão recusada, conforme os termos aplicáveis."]],
  devolucoes:["Trocas e devoluções",[]],
  consignacao:["Política de consignação",["Modelo em revisão. A consignação tem prazo indeterminado. A solicitação de retirada depende da disponibilidade da peça. O frete de retorno é pago pelo proprietário, sem taxa adicional de devolução normal.","Curva de desconto por tempo anunciado: a partir da primeira publicação válida da peça, o valor pode receber redução acumulada sobre o preço inicial conforme o tempo em estoque (padrão inicial de 0% de 0 a 30 dias, 5% de 31 a 60 dias, 10% de 61 a 90 dias, 15% de 91 a 120 dias, 20% de 121 a 180 dias e 25% acima de 180 dias).","O preço efetivo nunca fica abaixo do preço mínimo autorizado na proposta aceita, e as participações do proprietário e do D Novo acompanham proporcionalmente o valor final de venda."]],
};

export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{page:string}>}) {
  const {page}=await params;
  const publicPage=Boolean(catalog[page]||info[page]||["venda","marcas"].includes(page));
  return {title:catalog[page]??info[page]?.[0]??({venda:"Venda suas peças",conta:"Minha conta",admin:"Operação","marcas":"Marcas","recuperar-senha":"Recuperar senha","meus-dados":"Meus dados"} as Record<string,string>)[page]??"D Novo",...(publicPage?{}:{robots:{index:false,follow:false}})};
}
export default async function Page({params,searchParams}:{params:Promise<{page:string}>;searchParams:Promise<Record<string,string|undefined>>}) {
  const [{page},query]=await Promise.all([params,searchParams]);
  if(catalog[page]) return <Catalog page={page} query={query}/>;
  if(page==="devolucoes") return <div className="wrap page"><PageTitle kicker="D NOVO" title={info[page][0]}/><div className="panel"><ReturnPolicy/><Link className="button primary" href="/conta?aba=devolucao#compras">Solicitar devolução</Link></div></div>;
  if(info[page]) return <div className="wrap page"><PageTitle kicker="D NOVO" title={info[page][0]}/><div className="panel prose">{info[page][1].map(p=><p key={p}>{p}</p>)}<div className="inline"><Link className="button primary" href="/comprar">Explorar a loja</Link><TextLink href="/venda">Venda suas peças</TextLink></div></div></div>;
  if(page==="marcas") {
    const [brands,logos]=await Promise.all([rows<{brand:string;total:number}>(`SELECT brand,count(*)::int total FROM products WHERE status='available' AND ${hideDemoSql("")} GROUP BY brand ORDER BY brand`),brandLogoVersions()]);
    return <div className="wrap page"><PageTitle title="Marcas"/><div className="brand-grid">{brands.map(b=><Link className="brand-card" key={b.brand} href={"/comprar?marca="+encodeURIComponent(b.brand)}><BrandLogo brand={b.brand} version={logos.get(b.brand)} height={76}/><strong>{b.brand}</strong><span className="muted">{b.total} {b.total===1?"peça":"peças"}</span></Link>)}</div></div>;
  }
  if(page==="venda") return <div className="wrap page"><PageTitle kicker="VENDA SUAS PEÇAS" title="Seu acervo pode ganhar uma nova história."><p>Cadastre suas peças para receber uma proposta de compra direta ou consignação. A proposta vem antes do envio, e o frete até o D Novo é por conta de quem vende.</p></PageTitle><div className="metrics">{[["01","Cadastre","Envie fotos, medidas e informações sobre a conservação."],["02","Escolha","Veja os valores e escolha entre as modalidades disponíveis."],["03","Envie","Após o aceite, envie a peça para inspeção física. O frete até o D Novo é por sua conta, e você imprime a etiqueta aqui no site."]].map(([step,title,description])=><div className="panel" key={title}><span className="eyebrow">{step}</span><h3>{title}</h3><p>{description}</p></div>)}</div><div className="sell-shipping"><div><h2 id="sell-shipping">Quanto custa enviar até o D Novo?</h2><p>O envio da peça até o D Novo é por conta de quem vende. Veja uma estimativa a partir do seu CEP.</p></div><SellerShippingCalculator choosePieces labelledBy="sell-shipping"/></div><Link className="button primary" href="/cadastrar-peca">Cadastrar uma peça</Link></div>;
  if(page==="login"||page==="cadastro") {
    const register=page==="cadastro";
    return <div className="wrap page"><div className={register?"auth-card wide":"auth-card"}><PageTitle kicker="MINHA CONTA" title={register?"Criar conta":"Entrar"}><p>{register?"Cadastre-se para comprar, acompanhar pedidos e enviar suas peças.":"Entre para acompanhar suas compras, peças e repasses."}</p></PageTitle><Notice query={query}/><form className="panel stack" action={authenticate}><input type="hidden" name="mode" value={register?"register":"login"}/>
      {register&&<label>Seu nome<input name="name" autoComplete="name" required minLength={2}/></label>}
      <label>E-mail<input name="email" type="email" autoComplete="email" required/></label><PasswordInput label="Senha" autoComplete={register?"new-password":"current-password"} minLength={register?8:undefined}/>
      {register&&<ProfileFields/>}
      <SubmitButton>{register?"Criar minha conta":"Entrar"}</SubmitButton>
      <div className="inline"><TextLink href={register?"/login":"/cadastro"}>{register?"Já tenho conta":"Criar uma conta"}</TextLink>{!register&&<TextLink href="/recuperar-senha">Esqueci minha senha</TextLink>}</div></form>
      {process.env.DNOVO_DEMO==="1"&&<details><summary>Contas demonstrativas</summary><p>cliente@demo.dnovo.test, comprador@demo.dnovo.test ou admin@demo.dnovo.test</p><p>Senha de demonstração <code>DnovoLocal2026!</code></p></details>}</div></div>;
  }
  if(page==="recuperar-senha") {
    const token=typeof query.token==="string"?query.token:"";
    return <div className="wrap page"><div className="auth-card"><PageTitle kicker="MINHA CONTA" title={token?"Cadastrar nova senha":"Recuperar senha"}><p>{token?"Defina uma nova senha com pelo menos 8 caracteres.":"Informe seu e-mail cadastrado para receber o link de redefinição."}</p></PageTitle><Notice query={query}/>{token?<form className="panel stack" action={resetPassword}><input type="hidden" name="token" value={token}/><PasswordInput label="Nova senha" name="password" autoComplete="new-password" minLength={8}/><PasswordInput label="Confirmar nova senha" name="confirm" autoComplete="new-password" minLength={8}/><SubmitButton>Redefinir senha</SubmitButton><TextLink href="/login">Voltar para login</TextLink></form>:<form className="panel stack" action={requestPasswordReset}><label>E-mail<input name="email" type="email" autoComplete="email" required/></label><SubmitButton>Enviar link de recuperação</SubmitButton><TextLink href="/login">Voltar para login</TextLink></form>}</div></div>;
  }
  const authenticatedPages=["conta","meus-dados","admin","cadastrar-peca","favoritos","carrinho","checkout","carteira"];
  if(!authenticatedPages.includes(page)) notFound();
  const actor=await currentUser();
  if(!actor) redirect("/login");
  if(page==="meus-dados") {
    const data=await one<{profile:unknown;marketing_opt_in:boolean|number}>("SELECT profile,marketing_opt_in FROM users WHERE id=$1",[actor.id]);
    return <div className="wrap page"><div className="auth-card wide"><TextLink href="/conta">Minha conta</TextLink><PageTitle kicker="MINHA CONTA" title="Meus dados"><p>Mantenha sua ficha atualizada para receber sugestões de peças e marcas do seu estilo.</p></PageTitle><Notice query={query}/>
      <form className="panel stack" action={saveProfile}><label>Seu nome<input name="name" autoComplete="name" required minLength={2} defaultValue={actor.name}/></label><label>E-mail<input value={actor.email} disabled/></label>
      <ProfileFields profile={readProfile(data?.profile)} marketing={Boolean(data?.marketing_opt_in)}/><SubmitButton>Salvar meus dados</SubmitButton></form>
      <form className="panel stack" action={changePassword} id="alterar-senha"><h2>Alterar minha senha</h2><PasswordInput label="Senha atual" name="current" autoComplete="current-password"/><PasswordInput label="Nova senha" name="password" autoComplete="new-password" minLength={8}/><PasswordInput label="Confirmar nova senha" name="confirm" autoComplete="new-password" minLength={8}/><SubmitButton>Alterar senha</SubmitButton></form></div></div>;
  }
  if(page==="cadastrar-peca") return <div className="wrap page wizard-page"><PageTitle kicker={actor.role==="cliente"?"VENDA SUAS PEÇAS":"EQUIPE D NOVO"} title="Cadastrar uma peça"><p>Uma pergunta por vez. Leva uns 3 minutos.</p></PageTitle><Notice query={query}/><PieceWizard action={submitPiece} catalog={await getCatalog()} staff={actor.role!=="cliente"} startHouse={query.origem==="brecho"}/></div>;
  if(["favoritos","carrinho","checkout"].includes(page)) {
    const saved=page==="favoritos";
    if(!saved) await renewCartHolds(actor.id);
    const [products,config,holds,fichaRow]=await Promise.all([
      rows<Product>(`${PRODUCT_SELECT} JOIN ${saved?"favorites":"cart"} c ON p.id=c.product_id WHERE c.user_id=$1 AND p.status IN ${SHOPPABLE_SQL} ORDER BY p.name`,[actor.id]),
      commercial(),
      saved?[]:rows<{product_id:string;minutes:number;seconds:number}>(`SELECT product_id,ceil(extract(epoch from (added_at+make_interval(mins=>${CART_HOLD_MINUTES})-now()))/60)::int minutes,floor(extract(epoch from (added_at+make_interval(mins=>${CART_HOLD_MINUTES})-now())))::int seconds FROM cart WHERE user_id=$1`,[actor.id]),
      page==="checkout"?one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[actor.id]):null,
    ]);
    const ficha=readProfile(fichaRow?.profile);
    const fichaStreet=[[ficha.street,ficha.number].filter(Boolean).join(", "),ficha.complement,ficha.district].filter(Boolean).join(" - ");
    const holdSecs=new Map(holds.map(h=>[h.product_id,h.seconds]));
    const activeHolds=holds.filter(h=>h.seconds>0&&products.some(p=>p.id===h.product_id&&p.status==="available"));
    const holdSeconds=activeHolds.length?Math.min(...activeHolds.map(h=>h.seconds)):0;
    const subtotal=products.reduce((sum,p)=>sum+p.price,0);
    const coinTotal=products.reduce((sum,p)=>sum+calculatePieceCoins(p.price,config.coinRateCents,config.coinDiscountBps),0);
    const estimatedCashback=calculateOrderCashback(products,subtotal);
    const missingCashback=products.find(p=>p.cashback_bps&&p.cashback_min_amount&&subtotal<p.cashback_min_amount);
    const mpActive=isMercadoPagoConfigured();
    const paymentEnabled=isPaymentEnabled();
    const favBatches=Math.min(100,Math.max(1,Math.floor(Number(query.pagina)||1)));
    const favLimit=favBatches*12;
    const visibleSaved=saved?products.slice(0,favLimit):products;
    return <div className="wrap page">{!saved&&holdSeconds>0&&<CartTimer seconds={holdSeconds}/>}<PageTitle title={saved?"Favoritos":page==="checkout"?"Finalizar pedido":"Carrinho"}/><Notice query={query}/>
      {!products.length?<><Empty>{saved?"Você ainda não favoritou peças.":"Seu carrinho está vazio."}</Empty><TextLink href="/comprar">Explorar o acervo</TextLink></>:saved?<><div className="product-grid">{visibleSaved.map(item=><ProductCard item={item} key={item.id} saved back="/favoritos" coinConfig={config}/>)}</div>{products.length>favLimit&&<div className="pager load-more"><Link className="button primary" href={"/favoritos?pagina="+(favBatches+1)} scroll={false}>Ver mais</Link></div>}</>:
      <div className="split">
        <section className="panel"><h3>Peças selecionadas</h3>{products.map(p=><div className="row" key={p.id}><div className="thumb"><PieceImage src={p.image} name={p.name}/></div><div className="grow"><Link href={"/produto/"+p.slug}>{p.name}</Link><br/><small>{brl(p.price)} · {dnovoCoinFromPrice(p.price,config)}</small>{p.cashback_bps?<span className="discount-tag">+{formatBpsPercent(p.cashback_bps)}% cashback</span>:null}{p.status!=="available"&&<Status value={p.status}/>}{!saved&&p.status==="available"&&<><br/><CartTimer inline seconds={Math.max(0,holdSecs.get(p.id)??0)}/></>}</div>{page==="carrinho"&&<form action={productAction}><input type="hidden" name="id" value={p.id}/><input type="hidden" name="back" value="/carrinho"/><button className="button" name="action" value="remove">Remover</button></form>}</div>)}
        <div className="row"><span>Subtotal em R$</span><strong>{brl(subtotal)}</strong></div>
        <div className="row"><span>Equivalente em DNovoCoin</span><strong>{formatCoins(coinTotal)}</strong></div>
        {estimatedCashback>0&&<div className="row"><span>Cashback estimado (crédito em DNovoCoin)</span><strong>+{formatCoins(centsToCoins(estimatedCashback,config.coinRateCents))}</strong></div>}
        {missingCashback&&missingCashback.cashback_min_amount&&<p className="muted">Faltam {brl(missingCashback.cashback_min_amount-subtotal)} para ativar {formatBpsPercent(missingCashback.cashback_bps)}% de cashback na promoção {missingCashback.cashback_name}.</p>}
        {paymentEnabled&&<div className="row"><span>Frete</span><strong>{page==="checkout"?"Conforme a forma de envio":"Calculado no checkout"}</strong></div>}
        {page==="carrinho"&&<Link className="button primary" href="/checkout">Continuar para checkout</Link>}</section>
        {page==="checkout"&&(paymentEnabled?<form action={checkout} className="panel fields"><h3 className="span-2">Entrega</h3><label>Destinatário<input name="recipient" autoComplete="name" required defaultValue={actor.name}/></label><CheckoutShipping pieces={products.filter(p=>!p.free_shipping).length} initialCep={ficha.postal??""} subtotalCents={subtotal}/><label className="span-2">Endereço completo<input name="street" autoComplete="street-address" required defaultValue={fichaStreet}/></label><label>Cidade<input name="city" autoComplete="address-level2" required defaultValue={ficha.city??""}/></label><label>UF<input name="region" autoComplete="address-level1" required minLength={2} maxLength={2} defaultValue={ficha.state??""}/></label><label className="span-2">Cupom de desconto<input name="coupon" autoComplete="off" maxLength={30} placeholder="Digite o código, se tiver" style={{textTransform:"uppercase"}}/><small className="muted">Com cupom de frete grátis, o envio vai pela transportadora mais barata.</small></label><label className="span-2"><input type="checkbox" name="credits"/>Aplicar saldo e DNovoCoin elegíveis</label><label className="span-2"><input type="checkbox" name="terms" required/>Aceito os <Link href="/termos">{mpActive?"termos de compra":"termos sandbox-v1"}</Link></label><p className="span-2 muted">{mpActive?"Pagamento seguro via Mercado Pago (Pix ou Cartão de crédito).":"Pagamento Pix simulado. Nenhuma cobrança real será efetuada."}</p><button className="button primary span-2">Reservar e revisar pagamento</button></form>:<Empty>Checkout indisponível até a ativação do provedor.</Empty>)}
      </div>}</div>;
  }
  if(page==="carteira") {
    const [wallet,config]=await Promise.all([balances(actor.id),commercial()]);
    return <div className="wrap page"><PageTitle title="Minha carteira"/>{process.env.DNOVO_PAYMENT_SANDBOX==="1"&&<TextLink href="/saques">Meus saques</TextLink>}<Notice query={query}/><div className="metrics">
      <div className="panel">Saldo financeiro<strong>{brl(wallet.financial??0)}</strong></div>
      <div className="panel">Valores pendentes<strong>{brl(wallet.pending??0)}</strong></div>
      <div className="panel">Saldo em DNovoCoin<strong>{formatCoins(centsToCoins(wallet.principal??0,config.coinRateCents))}</strong><small className="muted">Equivalente a {brl(wallet.principal??0)}</small></div>
      <div className="panel">Bônus &amp; Cashback DNovoCoin<strong>{formatCoins(centsToCoins(wallet.promo??0,config.coinRateCents))}</strong><small className="muted">Equivalente a {brl(wallet.promo??0)}</small></div>
      <div className="panel">Reservado para compras<strong>{brl(wallet.reserved??0)}</strong></div>
      <div className="panel">Reservado para saques<strong>{brl(wallet.withdrawal_reserved??0)}</strong></div>
    </div><form className="panel stack narrow" action={walletAction}><h3>Converter saldo em DNovoCoin</h3><p className="muted">Ao converter seu saldo financeiro em DNovoCoin, você recebe +{formatBpsPercent(config.bonusBps)}% de bônus para compras na comunidade.</p><label>Valor (R$)<input type="text" inputMode="decimal" name="amount" placeholder="100,00" required/></label><button className="button primary" disabled={(wallet.financial??0)<100}>Confirmar conversão</button></form></div>;
  }
  if(page==="admin") {
    if(actor.role==="cliente") notFound();
    const canPieces=["review","receive","inspect","publish"].some(p=>permitted(actor,p));
    const canOrders=["orders","ship","finance"].some(p=>permitted(actor,p));
    await releaseExpiredReservations();
    const [pieces,orders,stats,commissions,returnQueue]=await Promise.all([
      canPieces?rows<Submission&{image:string|null}>(`SELECT s.id,${STAFF_STATUS_SQL} status,s.name,s.brand,(SELECT concat('/api/fotos/',f.id) FROM photos f WHERE f.submission_id=s.id ORDER BY CASE WHEN f.stage='submission' THEN 0 ELSE 1 END,f.position LIMIT 1) image FROM submissions s ORDER BY s.created_at DESC LIMIT 100`):[],
      canOrders?rows<Order>("SELECT id,status,subtotal,created_at FROM orders ORDER BY created_at DESC LIMIT 100"):[],
      one<{own:number;consigned:number;sold:number}>(`SELECT count(*) FILTER(WHERE mode='own' AND status='available')::int own,count(*) FILTER(WHERE mode='consigned' AND status='available')::int consigned,count(*) FILTER(WHERE status='sold')::int sold FROM products`),
      permitted(actor,"finance")?pendingCommissions():{count:0,total:0},
      canOrders?openReturns():[],
    ]);
    return <div className="wrap page"><PageTitle kicker="OPERAÇÃO" title="Painel administrativo"/><Notice query={query}/><div className="account-layout"><nav className="side" aria-label="Operação"><Link href="/cadastrar-peca?origem=brecho">Cadastrar peça do brechó</Link>{canPieces&&<a href="#avaliacoes">Aquisição e estoque</a>}{canOrders&&<a href="#pedidos">Pedidos e repasses</a>}{canOrders&&<a href="#devolucoes">Devoluções{returnQueue.length>0&&<span className="nav-badge">{returnQueue.length}</span>}</a>}{permitted(actor,"pricing")&&<Link href="/admin/liquidacoes">Liquidações</Link>}{permitted(actor,"pricing")&&<Link href="/admin/cashback">Promoções de cashback</Link>}{permitted(actor,"catalog")&&<Link href="/admin/cupons">Cupons de desconto</Link>}{permitted(actor,"finance")&&<Link href="/admin/financeiro">Financeiro</Link>}{permitted(actor,"finance")&&<Link href="/admin/saques">Saques</Link>}{permitted(actor,"catalog")&&<Link href="/admin/produtos">Peças anunciadas (tabela)</Link>}{permitted(actor,"finance")&&<Link href="/admin/comissoes">Comissões{commissions.count>0&&<span className="nav-badge">{commissions.count}</span>}</Link>}{permitted(actor,"orders")&&<Link href="/admin/clientes">Clientes</Link>}{permitted(actor,"orders")&&<Link href="/admin/newsletter">Newsletter</Link>}{permitted(actor,"users")&&<Link href="/admin/usuarios">Usuários</Link>}{permitted(actor,"catalog")&&<Link href="/admin/categorias">Categorias e subcategorias</Link>}{permitted(actor,"settings")&&<Link href="/admin/marcas">Logos das marcas</Link>}{permitted(actor,"settings")&&<Link href="/admin/configuracoes">Configurações e DNovoCoin</Link>}<Link href="/conta">Minha conta</Link></nav><div>
      {commissions.count>0&&<p className="notice commission-alert" role="status"><Bell size={18} aria-hidden="true"/><span>{commissions.count===1?"1 notificação de pagamento de comissão":`${commissions.count} notificações de pagamento de comissão`} · {brl(commissions.total)}</span> <Link className="text-link" href="/admin/comissoes">Ver comissões</Link></p>}
      <div className="metrics">{[["Estoque próprio",stats.own],["Consignado",stats.consigned],["Peças vendidas",stats.sold]].map(([name,value])=><div className="panel" key={name}>{name}<strong>{value}</strong></div>)}</div>
      {permitted(actor,"pricing")&&<form action={runPrices}><button className="button">Executar curva de preços</button></form>}
      {canPieces&&<section className="panel" id="avaliacoes"><h3>Aquisição e estoque</h3>{pieces.length?pieces.map(p=><div className="row" key={p.id}><div className="thumb"><PieceImage src={p.image} name={p.name}/></div><Link className="grow" href={"/pecas/"+p.id}>{p.name} · {p.brand}</Link><Status value={p.status}/></div>):<Empty>Nenhuma peça em avaliação.</Empty>}</section>}
      {canOrders&&<section className="panel" id="devolucoes"><h3>Devoluções</h3>{returnQueue.length?returnQueue.map(r=><div className="row" key={r.order_id}><Link href={"/pedidos/"+r.order_id+"#devolucao"}>#{r.order_id.slice(0,8)} · {r.name} · {returnKindNames[r.kind]} · {date(r.created_at)}</Link><Status value={r.status}/></div>):<Empty>Nenhuma devolução em aberto.</Empty>}</section>}
      {canOrders&&<section className="panel" id="pedidos"><h3>Pedidos e repasses</h3>{orders.length?orders.map(o=><div className="row" key={o.id}><Link href={"/pedidos/"+o.id}>#{o.id.slice(0,8)} · {date(o.created_at)} · {brl(o.subtotal)}</Link><Status value={o.status}/></div>):<Empty>Nenhum pedido registrado.</Empty>}</section>}
    </div></div></div>;
  }
  const [pieces,orders,wallet,ficha]=await Promise.all([rows<Submission>(`SELECT s.id,s.name,${OWNER_STATUS_SQL} status,s.brand FROM submissions s WHERE s.owner_id=$1 AND NOT s.house ORDER BY s.created_at DESC`,[actor.id]),listPurchases(actor.id),balances(actor.id),one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[actor.id])]);
  const returnsTab=query.aba==="devolucao";
  const returnable=orders.filter(o=>o.kinds.length);
  const returns=orders.filter(o=>o.returned);
  return <div className="wrap page"><PageTitle kicker="MINHA CONTA" title={"Olá, "+actor.name.split(" ")[0]}><p>Acompanhe suas peças, pedidos e valores.</p></PageTitle><div className="account-layout">
    <nav className="side" aria-label="Minha conta"><Link href="/meus-dados">Meus dados</Link><a href="#pecas">Minhas peças</a><Link href="/conta#compras">Minhas compras</Link><Link href="/conta?aba=devolucao#compras">Solicitar devolução</Link><Link href="/cadastrar-peca">Cadastrar peça</Link><Link href="/envios">Meus envios</Link><Link href="/liquidacoes">Autorizações de liquidação</Link><Link href="/carteira">Minha carteira</Link><Link href="/favoritos">Favoritos</Link>{actor.role!=="cliente"&&<Link href="/admin">Painel administrativo</Link>}<form action={logout}><button className="button">Sair</button></form></nav>
    <div>{!readProfile(ficha?.profile).cpf&&<p className="notice"><span>Complete sua ficha (estilo, marcas preferidas e endereço) para receber sugestões do seu jeito.</span> <Link className="text-link" href="/meus-dados">Completar meus dados</Link></p>}<div className="metrics">{[["Peças cadastradas",pieces.length],["Saldo disponível",brl(wallet.financial??0)],["Valores pendentes",brl(wallet.pending??0)]].map(([name,value])=><div className="panel" key={name}>{name}<strong>{value}</strong></div>)}</div>
    <section id="pecas" className="panel"><h3>Minhas peças</h3>{pieces.length?pieces.map(p=><div className="row" key={p.id}><Link href={"/pecas/"+p.id}>{p.name}</Link><Status value={p.status}/></div>):<Empty>Você ainda não cadastrou peças.</Empty>}</section>
    <section id="compras" className="panel"><h3>Minhas compras</h3><nav className="settings-tablist" aria-label="Minhas compras">{[["","Pedidos"],["devolucao","Devolução"]].map(([key,label])=><Link key={key} className="settings-tab" aria-current={returnsTab===Boolean(key)?"page":undefined} href={key?"/conta?aba=devolucao#compras":"/conta#compras"} scroll={false}>{label}</Link>)}</nav>
      {!returnsTab?(orders.length?orders.map(o=><div className="row" key={o.id}><Link href={"/pedidos/"+o.id}>#{o.id.slice(0,8)} · {date(o.created_at)} · {brl(o.subtotal)}</Link><Status value={o.status}/></div>):<Empty>Nenhum pedido realizado.</Empty>):<div className="stack returns-tab">
        {returnable.length>0&&<div><h4>Escolha o pedido</h4>{returnable.map(o=><div className="row" key={o.id}><div><Link href={"/pedidos/"+o.id}>#{o.id.slice(0,8)} · {date(o.created_at)}</Link><p className="muted">{o.names.join(", ")}{o.kinds.includes("credit")&&<><br/>Troca até {date(exchangeUntil(o))}</>}</p></div><Link className="button" href={`/pedidos/${o.id}/devolucao`} aria-label={`${o.kinds[0]==="cancel"?"Solicitar cancelamento":"Solicitar devolução"} do pedido ${o.id.slice(0,8)}`}>{o.kinds[0]==="cancel"?"Solicitar cancelamento":"Solicitar devolução"}</Link></div>)}</div>}
        {returns.length>0&&<div><h4>Suas solicitações</h4>{returns.map(o=><div className="row" key={o.id}><div><Link href={"/pedidos/"+o.id+"#devolucao"}>#{o.id.slice(0,8)} · {returnKindNames[o.returned!.original_order_status==="paid"?"cancel":o.returned!.kind]}</Link><p className="muted">{o.returned!.status!=="requested"?null:o.returned!.posting_code?<>Código de postagem: <strong>{o.returned!.posting_code}</strong></>:o.returned!.label_status==="issued"?<a className="text-link" href={"/api/devolucoes/"+o.id} target="_blank" rel="noreferrer">Imprimir etiqueta de postagem</a>:o.returned!.original_order_status!=="paid"?"Falta gerar a etiqueta de postagem.":null}</p></div><Status value={o.returned!.status}/></div>)}</div>}
        {!returnable.length&&!returns.length&&<Empty>Nenhum pedido para devolver no momento.</Empty>}
        <details open={!returns.length}><summary>Como funcionam as trocas e devoluções</summary><ReturnPolicy/></details>
      </div>}</section></div></div></div>;
}
async function Catalog({page,query}:{page:string;query:Record<string,string|undefined>}) {
  const taxonomy=await getCatalog();
  const categories=taxonomy.categories;
  const category=catalog[page]&&categories.find(c=>c===catalog[page])||query.categoria||"";
  const term=(query.q??"").slice(0,100);
  const gender=genders.find(g=>g===query.genero)??"";
  const ageGroup=ageGroups.find(a=>a===query.faixa)??"";
  const itemFilter=(query.item??"").slice(0,100);
  const sort=query.ordem??"recentes";
  const ordering=sort==="menor"?"p.price ASC":sort==="maior"?"p.price DESC":sort==="desconto"?"(p.initial_price-p.price)::numeric/p.initial_price DESC":"p.published_at DESC";
  const batches=Math.min(100,Math.max(1,Math.floor(Number(query.pagina)||1)));
  const limit=batches*12;
  await releaseExpiredReservations();
  const where=`WHERE p.status='available' AND ${hideDemoSql()} AND ${NOT_IN_CART_HOLD_SQL} AND ($1='' OR p.category=$1) AND ($2='' OR p.name ILIKE '%'||$2||'%' OR p.brand ILIKE '%'||$2||'%' OR p.description ILIKE '%'||$2||'%')
      AND ($3='' OR p.brand=$3) AND ($4='' OR p.condition=$4) AND ($5='' OR p.size ILIKE $5) AND ($6='' OR p.color ILIKE $6) AND ($7='' OR p.material ILIKE $7)
      AND (NOT $8::boolean OR p.price<p.initial_price) AND (NOT $9::boolean OR p.featured)
      AND ($10::integer=0 OR p.price >= $10) AND ($11::integer=0 OR p.price <= $11)
      AND ($12='' OR p.gender=$12 OR ($12<>'Unissex' AND p.gender='Unissex')) AND ($13='' OR p.age_group=$13) AND ($14='' OR p.item=$14)`;
  const filters=[category,term,query.marca??"",query.estado??"",query.tamanho??"",query.cor??"",query.material??"",page==="ofertas",page==="selecoes",priceFilter(query.min),priceFilter(query.max),gender,ageGroup,itemFilter];
  const available=`status='available' AND ${hideDemoSql("")}`;
  const [products,counted,brandOptions,sizes,config]=await Promise.all([
    rows<Product>(`${PRODUCT_SELECT} ${where} ORDER BY ${ordering},p.id LIMIT $15`,[...filters,limit+1]),
    one<{total:number}>(`SELECT count(*)::int total FROM products p ${where}`,filters),
    rows<{value:string}>(`SELECT DISTINCT brand value FROM products WHERE ${available} ORDER BY 1`),
    rows<{value:string}>(`SELECT DISTINCT size value FROM products WHERE ${available} AND size<>'' ORDER BY 1`),
    commercial(),
  ]);
  const total=counted?.total??0;
  const visibleProducts=products.slice(0,limit);
  const params=Object.fromEntries(Object.entries(query).filter((entry):entry is [string,string]=>typeof entry[1]==="string"&&entry[1]!==""&&!["pagina","erro","ok"].includes(entry[0])));
  const href=(changes:Record<string,string>)=>{const next=new URLSearchParams({...params,...changes});for(const key of [...next.keys()]) if(!next.get(key)) next.delete(key);const text=next.toString();return "/"+page+(text?"?"+text:"");};
  const labels:Record<string,string>={q:"Busca",categoria:"Categoria",genero:"Gênero",item:"Item",faixa:"Faixa",marca:"Marca",estado:"Conservação",tamanho:"Tamanho",cor:"Cor",material:"Material",min:"A partir de R$",max:"Até R$"};
  const applied=Object.keys(labels).filter(key=>params[key]);
  const panelFilters=applied.filter(key=>key!=="q").length;
  const moreOpen=Boolean(query.item||query.faixa||query.cor||query.material);
  const choices=(options:{value:string}[],current?:string)=>[...new Set([...(current?[current]:[]),...options.map(o=>o.value)])];
  const tabs:[string,string][]=[["Tudo","comprar"],...categoryLinks as [string,string][]];
  const carry=new URLSearchParams(Object.entries(params).filter(([key])=>["q","genero","ordem"].includes(key))).toString();
  return <div className="wrap page catalog-page"><PageTitle title={term&&page==="busca"?`Resultados para “${term}”`:catalog[page]}><p>{total===1?"1 peça única disponível":`${total} peças únicas disponíveis`}</p></PageTitle><Notice query={query}/>
    <nav className="category-tabs" aria-label="Filtrar por categoria">{tabs.map(([name,slug])=>{const current=slug==="comprar"?!category&&page!=="ofertas"&&page!=="novidades":category===name;return <Link key={slug} href={"/"+slug+(carry?"?"+carry:"")} aria-current={current?"page":undefined}>{name}</Link>;})}</nav>
    <div className="catalog-layout">
    <FiltersToggle active={panelFilters}><search className="filters-panel"><form className="stack">{term&&<input type="hidden" name="q" value={term}/>}{query.ordem&&<input type="hidden" name="ordem" value={query.ordem}/>}
      {!categories.includes(catalog[page])&&<label>Categoria<select name="categoria" defaultValue={category}><option value="">Todas</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>}
      <label>Gênero<select name="genero" defaultValue={gender}><option value="">Todos</option>{genders.map(g=><option key={g}>{g}</option>)}</select></label>
      <label>Tamanho<select name="tamanho" defaultValue={query.tamanho??""}><option value="">Todos</option>{choices(sizes,query.tamanho).map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Marca<select name="marca" defaultValue={query.marca??""}><option value="">Todas</option>{choices(brandOptions,query.marca).map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Conservação<select name="estado" defaultValue={query.estado??""}><option value="">Todas</option>{conditions.map(c=><option key={c}>{c}</option>)}</select></label>
      <fieldset className="price-range"><legend>Preço em R$</legend><input name="min" type="number" min={0} inputMode="numeric" placeholder="De" aria-label="Preço mínimo em R$" defaultValue={query.min}/><input name="max" type="number" min={0} inputMode="numeric" placeholder="Até" aria-label="Preço máximo em R$" defaultValue={query.max}/></fieldset>
      <details className="filters-more" open={moreOpen}><summary>Item, faixa, cor e material</summary><div className="stack">
        <label>Item<select name="item" defaultValue={itemFilter}><option value="">Todos os itens</option>{(category?[category]:categories).map(c=><optgroup key={c} label={c}>{taxonomy.items[c]?.map(i=><option key={c+i} value={i}>{i}</option>)}</optgroup>)}</select></label>
        <label>Faixa<select name="faixa" defaultValue={ageGroup}><option value="">Adulto e infantil</option>{ageGroups.map(a=><option key={a}>{a}</option>)}</select></label>
        <label>Cor<input name="cor" defaultValue={query.cor}/></label><label>Material<input name="material" defaultValue={query.material}/></label>
      </div></details>
      <button className="button primary">Filtrar</button></form></search></FiltersToggle>
    <div className="catalog-results">
      <div className="catalog-toolbar"><SortSelect value={sort}/></div>
      {applied.length>0&&<div className="applied-filters" aria-label="Filtros aplicados">{applied.map(key=><Link key={key} href={href({[key]:""})} aria-label={`Remover filtro ${labels[key]}: ${params[key]}`}>{["min","max"].includes(key)?labels[key]+" ":""}{params[key]}<X size={14} aria-hidden="true"/></Link>)}<Link className="text-link" href={"/"+(page==="busca"?"comprar":page)}>Limpar filtros</Link></div>}
      {visibleProducts.some(p=>p.demo)&&<p className="muted demo-note">Acervo demonstrativo · imagens ilustrativas</p>}
      {visibleProducts.length?<div className="product-grid">{visibleProducts.map(item=><ProductCard key={item.id} item={item} back={"/"+page} coinConfig={config}/>)}</div>:<><Empty>Nenhuma peça corresponde aos filtros.</Empty><p><TextLink href="/comprar">Ver todo o acervo</TextLink></p></>}
      {products.length>limit&&<div className="pager load-more"><Link className="button primary" href={href({pagina:String(batches+1)})} scroll={false}>Ver mais</Link></div>}
    </div></div>
  </div>;
}
function priceFilter(input?:string) {const price=Number(input??0);return Number.isFinite(price)&&price>0?Math.min(100000000,Math.round(price*100)):0;}
