import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { z } from "zod";
import { currentUser, permitted } from "../../../lib/auth";
import { one, rows } from "../../../lib/db";
import type { Order } from "../../../lib/shop";
import { commercial } from "../../../lib/workflow";
import { brl, centsToCoins, date, formatCoins } from "../../../domain/rules";
import { availableKinds,purchase,returnPieces,returnTracking,type BuyerReturn } from "../../../lib/returns";
import { exchangeUntil,returnKindNames } from "../../../domain/returns";
import { isMercadoPagoConfigured, isMercadoPagoSandboxToken, isPaymentEnabled } from "../../../lib/payments/mercadopago";
import { buyerReturn,orderAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { DropOffPoints } from "../../drop-off-points";
import { readProfile } from "../../../domain/customer";
import { Notice, PageTitle, Status, TextLink } from "../../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Detalhes do pedido",robots:{index:false,follow:false}};
export default async function OrderPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|undefined>>}) {
  const [actor,{id},query]=await Promise.all([currentUser(),params,searchParams]);
  if(!actor) redirect("/login");
  if(!z.uuid().safeParse(id).success) notFound();
  const order=await one<Order & {expired:boolean}>("SELECT *,expires_at<=now() expired FROM orders WHERE id=$1",[id]);
  const owner=order?.user_id===actor.id;
  if(!order||(!owner&&!["orders","ship","finance","inspect"].some(p=>permitted(actor,p)))) notFound();
  const [items,credits,payouts,config]=await Promise.all([
    rows<{name:string;slug:string;price:number}>("SELECT p.name,p.slug,i.price FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=$1",[id]),
    rows<{account:string;amount:number}>("SELECT account,amount FROM order_credits WHERE order_id=$1",[id]),
    permitted(actor,"finance")?rows<{id:string;amount:number;status:string}>("SELECT id,amount,status FROM payouts WHERE order_id=$1",[id]):[],
    commercial(),
  ]);
  const hidden=(action:string)=><><input type="hidden" name="id" value={id}/><input type="hidden" name="back" value={"/pedidos/"+id}/><input type="hidden" name="action" value={action}/></>;
  const returned=await one<BuyerReturn>("SELECT * FROM buyer_returns WHERE order_id=$1",[id]);
  const [paid,pieces]=await Promise.all([purchase(id),returnPieces(id)]);
  const kinds=paid&&owner&&!returned&&isPaymentEnabled()?availableKinds(paid,pieces):[];
  const returning=returned?pieces.filter(p=>!returned.items||returned.items.includes(p.product_id)):[];
  const labelReady=returned?.label_status==="issued";
  const returnCode=returned?await returnTracking(returned):null;
  const postal=returned&&owner?readProfile((await one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[actor.id]))?.profile).postal??"":"";
  const canInspect=Boolean(returned&&permitted(actor,"inspect")&&(returned.status==="in_transit"||(returned.status==="requested"&&(returned.original_order_status==="paid"||labelReady||returned.posting_code))));
  const keptPayout=payouts.some(p=>p.status==="available");
  const expired=order.status==="pending"&&order.expired;
  const mpConfigured=isMercadoPagoConfigured();
  const mpSandbox=isMercadoPagoSandboxToken();
  const sandbox=process.env.DNOVO_PAYMENT_SANDBOX==="1";
  const rawAddress=(order as {address?:unknown}).address;
  const address=(typeof rawAddress==="string"?(()=>{try{return JSON.parse(rawAddress);}catch{return null;}})():rawAddress) as {shipping?:{name?:string;prazo?:string}}|null;
  const shippingInfo=address?.shipping;
  return <div className="wrap page"><TextLink href={owner?"/conta":"/admin"}>{owner?"Minha conta":"Painel administrativo"}</TextLink><PageTitle kicker="PEDIDOS" title={"Pedido #"+id.slice(0,8)}><p>Criado em {date(order.created_at)}</p></PageTitle><Notice query={query}/>
    <div className="split"><section className="panel"><Status value={order.status}/>{order.tracking&&<p>Rastreamento: {order.tracking}</p>}
      {items.map(item=><div className="row" key={item.slug}><Link href={"/produto/"+item.slug}>{item.name}</Link><strong>{brl(item.price)}</strong></div>)}
      <div className="row"><span>Frete{shippingInfo?.name?` · ${shippingInfo.name}${shippingInfo.prazo?` (${shippingInfo.prazo})`:""}`:""}</span><strong>{order.shipping===0?"Grátis":brl(order.shipping)}</strong></div>
      {(order.discount??0)>0&&<div className="row"><span>Cupom {order.coupon_code} (peças)</span><strong>−{brl(order.discount??0)}</strong></div>}{(order.shipping_discount??0)>0&&<div className="row"><span>Cupom {order.coupon_code} (frete)</span><strong>−{brl(order.shipping_discount??0)}</strong></div>}
      {credits.map(c=><div className="row" key={c.account}><span>{{financial:"Saldo financeiro",principal:"DNovoCoin convertido",promo:"Bônus & Cashback DNovoCoin"}[c.account]}</span><strong>−{brl(c.amount)}</strong></div>)}
      <div className="row"><span>Total do pagamento</span><strong>{brl(order.external_amount)}</strong></div>
      {(order.cashback_amount??0)>0&&<div className="row"><span>{order.status==="paid"||order.status==="shipped"||order.status==="delivered"?"Cashback creditado na carteira":"Cashback previsto após pagamento"}</span><strong>+{formatCoins(centsToCoins(order.cashback_amount??0,config.coinRateCents))}</strong></div>}
    </section><div>
      {owner&&order.status==="pending"&&(expired?<section className="panel"><p role="alert">A reserva expirou.</p></section>:order.external_amount===0?<form action={orderAction} className="panel stack">{hidden("pay_credits")}<h3>Pagamento com créditos</h3><p>O valor total deste pedido está coberto pelo seu saldo e créditos.</p><button className="button primary">Confirmar pedido com saldo/créditos</button></form>:<div className="stack">
        {mpConfigured&&<form action={orderAction} className="panel stack">{hidden("pay_mp")}<h3>Pagamento via Mercado Pago {mpSandbox&&<Status value="Teste (Sandbox)"/>}</h3><p>Pague com Pix ou Cartão de crédito no ambiente seguro do Mercado Pago.</p><button className="button primary">Pagar com Mercado Pago</button></form>}
        {sandbox&&<form action={orderAction} className="panel stack">{hidden("pay")}<h3>Pagamento sandbox</h3><p>Nenhuma cobrança real será efetuada.</p><button className={mpConfigured?"button":"button primary"}>Simular pagamento Pix</button></form>}
      </div>)}
      {permitted(actor,"ship")&&order.status==="paid"&&<form action={orderAction} className="panel stack">{hidden("ship")}<label>Rastreamento do pedido<input name="tracking" required/></label><button className="button primary">Registrar expedição</button></form>}
      {permitted(actor,"ship")&&order.status==="shipped"&&<form action={orderAction} className="panel">{hidden("deliver")}<button className="button primary">Confirmar entrega</button></form>}
      {payouts.length>0&&<section className="panel"><h3>Repasses consignados</h3>{payouts.map(p=><div className="row" key={p.id}><Status value={p.status}/><strong>{brl(p.amount)}</strong></div>)}
        {order.status==="delivered"&&payouts.some(p=>p.status==="pending")&&<form action={orderAction}>{hidden("release")}<button className="button primary">Validar liberação de repasses</button></form>}</section>}
      {kinds.length>0&&<section className="panel stack"><h3>{kinds[0]==="cancel"?"Mudou de ideia?":"Precisa devolver?"}</h3><p>{kinds[0]==="cancel"?"O pedido ainda não saiu. Você pode cancelar e receber o valor pago de volta.":"Você pode solicitar a devolução deste pedido."}</p><Link className="button" href={`/pedidos/${id}/devolucao`}>{kinds[0]==="cancel"?"Solicitar cancelamento":"Solicitar devolução"}</Link></section>}
      {returned&&<section className="panel stack" id="devolucao"><h3>{returned.original_order_status==="paid"?"Cancelamento":"Devolução"}</h3><div className="inline"><Status value={returned.status}/><span className="muted">{returnKindNames[returned.original_order_status==="paid"?"cancel":returned.kind]}</span></div>
        <p>{returning.map(p=>`${p.name} (${p.sku})`).join(", ")}</p><p>Motivo: {returned.reason}</p>
        {returned.credit_amount&&<p>Valor da troca: <strong>{brl(returned.credit_amount)}</strong> em DNovoCoin, já sem o custo do envio.</p>}
        {returned.posting_code&&<p>Código de postagem: <strong>{returned.posting_code}</strong></p>}
        {returnCode&&<p>Rastreamento de retorno: <strong>{returnCode}</strong></p>}
        {returned.inspection&&(returned.status==="refused"||!owner)&&<p>Conferência: {returned.inspection}</p>}
        {returned.status==="refunded"&&<p>{order.external_amount===0?"Créditos restituídos conforme a origem.":order.payment_provider==="mercadopago"?"Pagamento reembolsado via Mercado Pago. Créditos restituídos conforme a origem.":"Pagamento reembolsado em sandbox. Créditos restituídos conforme a origem."}</p>}
        {returned.status==="credited"&&<p>O valor está na carteira. {owner&&<Link className="text-link" href="/carteira">Ver minha carteira</Link>}</p>}
        {owner&&returned.status==="requested"&&returned.original_order_status!=="paid"&&<>
          {returned.kind==="credit"&&paid&&<p className="notice">Poste o pacote até {date(exchangeUntil(paid))}. Depois dessa data a troca não é processada.</p>}
          {!labelReady&&!returned.posting_code&&<form className="stack" action={buyerReturn}>{hidden("label")}<p>Gere a etiqueta de postagem para enviar as peças de volta.</p><SubmitButton>Gerar etiqueta de postagem</SubmitButton><TextLink href="/meus-dados">Conferir meu endereço</TextLink></form>}
          {labelReady&&<><p>Imprima, cole no pacote e leve ao ponto de postagem. Depois, toque em Já postei.</p><div className="inline"><a className="button primary" href={"/api/devolucoes/"+id} target="_blank" rel="noreferrer">Imprimir etiqueta</a><form action={buyerReturn}>{hidden("posted")}<SubmitButton className="button">Já postei</SubmitButton></form></div><DropOffPoints postal={postal} company="Correios"/></>}
          {!labelReady&&<details open={Boolean(returned.posting_code)}><summary>{returned.posting_code?"Já postei":"Já postei por conta própria"}</summary><form className="stack" action={buyerReturn}>{hidden("tracking")}<label>Rastreamento de retorno<input name="value" required minLength={4} maxLength={70}/></label><button className="button">Registrar postagem de retorno</button></form></details>}
        </>}
        {permitted(actor,"ship")&&returned.status==="requested"&&returned.original_order_status!=="paid"&&!returned.label_status&&<form className="stack" action={buyerReturn}>{hidden("code")}<label>Código de postagem para a cliente<input name="value" required minLength={4} maxLength={70} defaultValue={returned.posting_code??""}/></label><button className="button">Enviar código de postagem</button></form>}
        {canInspect&&<form className="stack" action={buyerReturn}><input type="hidden" name="id" value={id}/><input type="hidden" name="back" value={"/pedidos/"+id}/><label>Conferência do retorno<textarea name="value" required minLength={4} maxLength={1000}/></label><p className="muted">Se não aceitar, a cliente recebe este texto como motivo.</p><div className="inline"><button className="button primary" name="action" value="inspect">Registrar conferência</button><button className="button" name="action" value="refuse">Não aceitar devolução</button></div></form>}
        {permitted(actor,"finance")&&returned.status==="inspected"&&<form className="stack" action={buyerReturn}>{hidden("refund")}{keptPayout&&["credit","defect"].includes(returned.kind)&&<p className="notice">Há repasse já liberado neste pedido. Ele fica com a dona, e a peça devolvida passa a ser do D Novo.</p>}<button className="button primary">{returned.kind==="credit"?`Creditar ${brl(returned.credit_amount??0)} em DNovoCoin`:order.payment_provider==="mercadopago"?"Confirmar reembolso":"Confirmar reembolso sandbox"}</button></form>}
      </section>}
    </div></div>
  </div>;
}
