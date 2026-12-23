import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../lib/auth";
import { one,rows } from "../../lib/db";
import { date,options,type Option } from "../../domain/rules";
import { readProfile } from "../../domain/customer";
import { SellerShippingCalculator } from "../shipping-calculator";
import { labelAction, registerInbound } from "../actions";
import { brl } from "../../domain/rules";
import { PIECES_PER_BOX, isShippingConfigured } from "../../lib/shipping";
import { isPaymentEnabled } from "../../lib/payments/mercadopago";
import { labelPieces, listLabels, senderFrom } from "../../lib/inbound-labels";
import { InboundLabelForm } from "../inbound-label-form";
import { DropOffPoints } from "../drop-off-points";
import { SubmitButton } from "../submit-button";
import { Empty,Notice,PageTitle,TextLink } from "../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Meus envios",robots:{index:false,follow:false}};
export default async function Inbound({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
 const user=await currentUser();
 if(!user) redirect("/login");
 const [eligible,shipments,brand,query,ficha,labels]=await Promise.all([
  rows<{id:string;name:string;option:Option}>(`SELECT s.id,s.name,a.option FROM submissions s
    JOIN LATERAL (SELECT id FROM proposals WHERE submission_id=s.id ORDER BY version DESC LIMIT 1) p ON true
    JOIN acceptances a ON a.proposal_id=p.id WHERE s.owner_id=$1 AND s.status='PROPOSAL_ACCEPTED' ORDER BY s.name`,[user.id]),
  rows<{id:string;tracking:string;carrier:string;dispatched_at:string;expected:number;received:number}>(`SELECT i.*,count(s.id)::int expected,count(s.received_at)::int received
    FROM inbound_shipments i JOIN submissions s ON s.inbound_id=i.id WHERE i.owner_id=$1 GROUP BY i.id ORDER BY i.dispatched_at DESC`,[user.id]),
  one<{value:{inboundAddress:string}}>("SELECT value FROM settings WHERE key='brand'"),searchParams,
  one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[user.id]),listLabels(user.id),
 ]);
 const labeled=new Set(labels.filter(l=>l.status!=="refund_due").flatMap(labelPieces));
 const unlabeled=eligible.filter(e=>!labeled.has(e.id));
 const sender=senderFrom(user.name,user.email,ficha?.profile);
 const postal=readProfile(ficha?.profile).postal??"";
 const canBuy=isPaymentEnabled()&&isShippingConfigured();
 return <div className="wrap page"><TextLink href="/conta">Minha conta</TextLink><PageTitle title="Meus envios"><p>Reúna peças com propostas aceitas em um mesmo pacote. O envio até o D Novo é por sua conta.</p></PageTitle><Notice query={query}/>
  {labels.filter(l=>l.status!=="dispatched").map(l=>{
   const names=labelPieces(l).map(id=>eligible.find(e=>e.id===id)?.name).filter(Boolean);
   const button=(action:string,label:string,primary=false)=><form action={labelAction}><input type="hidden" name="id" value={l.id}/><input type="hidden" name="action" value={action}/><SubmitButton className={primary?"button primary":"button"}>{label}</SubmitButton></form>;
   return <section className="panel stack narrow inbound-label" key={l.id}><h3>{l.status==="pending"?"Falta pagar a etiqueta":l.status==="refund_due"?"Pagamento em reembolso":l.status==="issued"?"Etiqueta pronta":"Pagamento confirmado"}</h3>
    <p>{l.service_name} · {brl(l.price)}{names.length>0&&<> · {names.join(", ")}</>}</p>
    {l.status==="pending"&&<><p className="muted">Se você já pagou, a confirmação aparece aqui em instantes. Atualize a página.</p><div className="inline">{l.checkout_url&&<a className="button primary" href={l.checkout_url}>Pagar com Mercado Pago</a>}{process.env.DNOVO_PAYMENT_SANDBOX==="1"&&button("pay_sandbox","Simular pagamento Pix",true)}{button("cancel","Trocar forma de envio")}</div></>}
    {(l.status==="paid"||l.status==="issuing")&&<><p>A etiqueta ainda está sendo emitida.</p>{button("issue","Gerar etiqueta agora",true)}</>}
    {l.status==="refund_due"&&<p>As peças já tinham outra etiqueta ou já foram enviadas. Nossa equipe vai devolver este pagamento.</p>}
    {l.status==="issued"&&<>{l.tracking&&<p>Rastreamento: <strong>{l.tracking}</strong></p>}<p>Imprima, cole na caixa e leve ao ponto de postagem. Depois, toque em Já postei.</p>
     <div className="inline"><a className="button primary" href={"/api/etiquetas/"+l.id} target="_blank" rel="noreferrer">Imprimir etiqueta</a>{names.length>0&&button("dispatch","Já postei")}</div>
     <DropOffPoints postal={sender?.postal_code??postal} company={l.company}/></>}
   </section>;})}
  {unlabeled.length>0&&(canBuy&&sender?<InboundLabelForm key={unlabeled.map(e=>e.id).join()} pieces={unlabeled.map(({id,name})=>({id,name}))} postal={sender.postal_code} max={PIECES_PER_BOX}/>:<>
   {canBuy&&<p className="notice"><span>Para comprar a etiqueta, complete nome e sobrenome, telefone e endereço.</span> <Link className="text-link" href="/meus-dados">Completar meus dados</Link></p>}
   <SellerShippingCalculator initialCep={postal} choosePieces/></>)}
  {unlabeled.length>0&&<details className="panel narrow"><summary>Já tenho uma etiqueta ou postei por conta própria</summary><form action={registerInbound} className="stack">
   <p>O frete é pago por você. Identifique a embalagem com o código do lote registrado abaixo e separe as peças internamente.</p>
   <p>{brand.value.inboundAddress||"Endereço de recebimento pendente de configuração."}</p>
   {unlabeled.map(item=><label key={item.id}><input name="pieces" type="checkbox" value={item.id}/>{item.name} · {options[item.option]}</label>)}
   <div className="fields"><label>Transportadora<input name="carrier" required maxLength={100}/></label><label>Código de rastreamento<input name="tracking" minLength={4} maxLength={70} required/></label></div>
   <button className="button primary">Registrar lote</button>
  </form></details>}
  <section className="panel"><h3>Lotes registrados</h3>{shipments.length?shipments.map(s=><div className="row" key={s.id}><div><strong>{s.tracking}</strong><p className="muted">{s.carrier||"Transportadora não informada"} · {date(s.dispatched_at)} · <code>{s.id}</code></p></div><span>{s.received}/{s.expected} recebidas</span></div>):<Empty>Você ainda não registrou envios. Veja suas <Link href="/conta#pecas">peças cadastradas</Link>.</Empty>}</section>
 </div>;
}
