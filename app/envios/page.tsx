import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../lib/auth";
import { one,rows } from "../../lib/db";
import { date,options,type Option } from "../../domain/rules";
import { readProfile } from "../../domain/customer";
import { SellerShippingCalculator } from "../shipping-calculator";
import { registerInbound } from "../actions";
import { Empty,Notice,PageTitle,TextLink } from "../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Meus envios",robots:{index:false,follow:false}};
export default async function Inbound({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
 const user=await currentUser();
 if(!user) redirect("/login");
 const [eligible,shipments,brand,query,ficha]=await Promise.all([
  rows<{id:string;name:string;option:Option}>(`SELECT s.id,s.name,a.option FROM submissions s
    JOIN LATERAL (SELECT id FROM proposals WHERE submission_id=s.id ORDER BY version DESC LIMIT 1) p ON true
    JOIN acceptances a ON a.proposal_id=p.id WHERE s.owner_id=$1 AND s.status='PROPOSAL_ACCEPTED' ORDER BY s.name`,[user.id]),
  rows<{id:string;tracking:string;carrier:string;dispatched_at:string;expected:number;received:number}>(`SELECT i.*,count(s.id)::int expected,count(s.received_at)::int received
    FROM inbound_shipments i JOIN submissions s ON s.inbound_id=i.id WHERE i.owner_id=$1 GROUP BY i.id ORDER BY i.dispatched_at DESC`,[user.id]),
  one<{value:{inboundAddress:string}}>("SELECT value FROM settings WHERE key='brand'"),searchParams,
  one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[user.id]),
 ]);
 return <div className="wrap page"><TextLink href="/conta">Minha conta</TextLink><PageTitle title="Meus envios"><p>Reúna peças com propostas aceitas em um mesmo pacote. O envio até o D Novo é por sua conta.</p></PageTitle><Notice query={query}/>
  {eligible.length>0&&<SellerShippingCalculator initialCep={readProfile(ficha?.profile).postal} choosePieces/>}
  {eligible.length>0&&<form action={registerInbound} className="panel stack narrow"><h3>Novo lote</h3>
   <p>O frete é pago por você. Identifique a embalagem com o código do lote registrado abaixo e separe as peças internamente.</p>
   <p>{brand.value.inboundAddress||"Endereço de recebimento pendente de configuração."}</p>
   {eligible.map(item=><label key={item.id}><input name="pieces" type="checkbox" value={item.id}/>{item.name} · {options[item.option]}</label>)}
   <div className="fields"><label>Transportadora<input name="carrier" required maxLength={100}/></label><label>Código de rastreamento<input name="tracking" minLength={4} maxLength={70} required/></label></div>
   <button className="button primary">Registrar lote</button>
  </form>}
  <section className="panel"><h3>Lotes registrados</h3>{shipments.length?shipments.map(s=><div className="row" key={s.id}><div><strong>{s.tracking}</strong><p className="muted">{s.carrier||"Transportadora não informada"} · {date(s.dispatched_at)} · <code>{s.id}</code></p></div><span>{s.received}/{s.expected} recebidas</span></div>):<Empty>Você ainda não registrou envios. Veja suas <Link href="/conta#pecas">peças cadastradas</Link>.</Empty>}</section>
 </div>;
}
