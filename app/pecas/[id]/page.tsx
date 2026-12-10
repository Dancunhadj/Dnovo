import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { z } from "zod";
import { currentUser, permitted } from "../../../lib/auth";
import { one, rows } from "../../../lib/db";
import { latestInspection, latestProposal, type Submission } from "../../../lib/workflow";
import { brl, date, options, share, statusNames } from "../../../domain/rules";
import { formatBrlInput } from "../../../lib/money";
import { pieceAction } from "../../actions";
import { Notice, PageTitle, PieceImage, Status, TextLink } from "../../ui";
import { InspectionForm } from "./inspection-form";
export const dynamic="force-dynamic";
export const metadata={title:"Detalhes da peça",robots:{index:false,follow:false}};
export default async function Piece({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|undefined>>}) {
  const [actor,{id},query]=await Promise.all([currentUser(),params,searchParams]);
  if(!actor) redirect("/login");
  if(!z.uuid().safeParse(id).success) notFound();
  const item=await one<Submission>("SELECT * FROM submissions WHERE id=$1",[id]);
  const owner=item?.owner_id===actor.id;
  if(!item||(!owner&&!["review","receive","inspect","publish"].some(p=>permitted(actor,p)))) notFound();
  const [proposal,inspection,photos,timeline,brand,product]=await Promise.all([
    latestProposal(id),latestInspection(id),rows<{id:string;stage:string}>("SELECT id,stage FROM photos WHERE submission_id=$1 ORDER BY position",[id]),
    rows<{action:string;created_at:string}>("SELECT action,created_at FROM audit WHERE entity_id=$1 ORDER BY created_at",[id]),
    one<{value:{inboundAddress:string}}>("SELECT value FROM settings WHERE key='brand'"),
    one<{slug:string;mode:string;status:string;price:number}>("SELECT slug,mode,status,price FROM products WHERE submission_id=$1",[id]),
  ]);
  const submissionPhotos=photos.filter(p=>p.stage!=="inspection");
  const inspectionPhotos=photos.filter(p=>p.stage==="inspection");
  const suggestedResale=item.status==="REVISION_REQUIRED"&&inspection?.suggested_resale?inspection.suggested_resale:proposal?.resale;
  const suggestedFloor=proposal?.floor&&suggestedResale?Math.min(proposal.floor,suggestedResale):proposal?.floor;
  const suggestedDirect=proposal?.direct&&suggestedResale?Math.min(proposal.direct,suggestedResale):proposal?.direct;
  const href="/pecas/"+id;
  const hidden=(action:string)=><><input type="hidden" name="id" value={id}/><input type="hidden" name="back" value={href}/><input type="hidden" name="action" value={action}/></>;
  const proposalActive=Boolean(proposal&&!proposal.expired&&["PROPOSAL_SENT","REVISION_SENT"].includes(item.status));
  const quote=proposal?proposal.resale-share(proposal.resale,proposal.commission_bps):0;
  return <div className="wrap page"><TextLink href={owner?"/conta":"/admin"}>{owner?"Minha conta":"Painel administrativo"}</TextLink><PageTitle kicker={item.category.toUpperCase()} title={item.name}><p>{item.brand} · {item.size} · {item.condition}</p></PageTitle><Notice query={query}/>
    <div className="detail"><div>
      <div className="panel"><Status value={item.status}/><p>{item.description}</p>{item.tracking&&<p>Rastreamento: <strong>{item.tracking}</strong></p>}{item.inbound_id&&<p>Lote: <code>{item.inbound_id}</code></p>}{product&&product.status!=="withdrawn"&&<p><Link href={"/produto/"+product.slug}>Ver anúncio · {brl(product.price)}</Link></p>}
      <div className="inline">{submissionPhotos.map((p,i)=><a key={p.id} href={"/api/fotos/"+p.id} className="thumb private-thumb" aria-label={"Abrir foto "+(i+1)}><PieceImage src={"/api/fotos/"+p.id} name={"Foto "+(i+1)}/></a>)}</div></div>
      {inspection&&<section className="panel stack"><h3>Última inspeção física</h3><div><Status value={inspection.result}/> <span className="muted">· {date(inspection.created_at)}</span></div><p>{inspection.notes}</p>{inspection.suggested_resale&&<p>Novo valor sugerido: <strong>{brl(inspection.suggested_resale)}</strong></p>}{inspectionPhotos.length>0&&<div className="inline">{inspectionPhotos.map((p,i)=><a key={p.id} href={"/api/fotos/"+p.id} className="thumb private-thumb" aria-label={"Abrir foto da inspeção "+(i+1)}><PieceImage src={"/api/fotos/"+p.id} name={"Foto da inspeção "+(i+1)}/></a>)}</div>}</section>}
      <section className="panel"><h3>Linha do tempo</h3><ol className="timeline">{timeline.map((e,i)=><li key={i}><strong>{statusNames[e.action]??({"respond":"Resposta registrada","withdraw":"Retirada solicitada","return":"Devolução registrada"} as Record<string,string>)[e.action]??e.action}</strong> · {date(e.created_at)}</li>)}</ol></section>
    </div><div>
      {proposal&&<section className="panel"><h3>Proposta · versão {proposal.version}</h3><p>Válida até {date(proposal.expires_at)} · revenda estimada de {brl(proposal.resale)}</p><p>Preço mínimo consignado {brl(proposal.floor)} · comissão {proposal.commission_bps/100}% · bonificação {proposal.bonus_bps/100}%</p><p>Curva de desconto acumulado: {proposal.curve.map(b=>b/100+"%").join(" / ")}.</p>{proposal.note&&<p>{proposal.note}</p>}
        <dl>{[proposal.direct,proposal.direct+share(proposal.direct,proposal.bonus_bps),quote,quote+share(quote,proposal.bonus_bps)].map((value,i)=><div className="row" key={i}><dt>{Object.values(options)[i]}</dt><dd>{brl(value)}</dd></div>)}</dl>
        {owner&&proposalActive&&<form className="stack" action={pieceAction}>{hidden("respond")}<input type="hidden" name="proposal" value={proposal.id}/><label>Modalidade<select name="option">{Object.entries(options).map(([key,label])=><option value={key} key={key}>{label}</option>)}<option value="declined">Recusar proposta</option></select></label><label><input type="checkbox" name="terms"/>Aceito os <Link href="/termos">termos {proposal.terms_version}</Link> ao escolher uma modalidade.</label><button className="button primary">Registrar escolha</button></form>}
      </section>}
      {permitted(actor,"review")&&["SUBMITTED","PROPOSAL_SENT","REVISION_REQUIRED","REVISION_SENT"].includes(item.status)&&<form action={pieceAction} className="panel stack">{hidden("propose")}<h3>Emitir proposta verificada</h3>
        {item.status==="REVISION_REQUIRED"&&inspection?.suggested_resale&&<p className="muted">Valor sugerido na inspeção física: <strong>{brl(inspection.suggested_resale)}</strong></p>}
        <label>Revenda estimada (R$)<input name="resale" type="text" inputMode="decimal" placeholder="1.234,56" required defaultValue={formatBrlInput(suggestedResale)}/></label>
        <label>Preço mínimo (R$)<input name="floor" type="text" inputMode="decimal" placeholder="800,00" required defaultValue={formatBrlInput(suggestedFloor)}/></label>
        <label>Compra direta (R$)<input name="direct" type="text" inputMode="decimal" placeholder="450,00" required defaultValue={formatBrlInput(suggestedDirect)}/></label>
        <label>Condições e observações<textarea name="note" maxLength={1000}/></label><button className="button primary">Aprovar e enviar proposta</button></form>}
      {owner&&item.status==="PROPOSAL_ACCEPTED"&&<form action={pieceAction} className="panel stack">{hidden("dispatch")}<h3>Registrar envio</h3><p>Identifique a embalagem com o código {id}. O frete de entrada é pago pelo proprietário.</p><p>{brand?.value.inboundAddress||"Endereço de recebimento pendente de configuração. Use dados fictícios no sandbox."}</p><label>Código de rastreamento<input name="tracking" required/></label><button className="button primary">Registrar rastreamento</button><TextLink href="/envios">Enviar várias peças juntas</TextLink></form>}
      {permitted(actor,"receive")&&item.status==="IN_TRANSIT"&&<form action={pieceAction} className="panel">{hidden("receive")}<button className="button primary">Confirmar recebimento físico</button></form>}
      {permitted(actor,"inspect")&&item.status==="RECEIVED"&&<InspectionForm id={id} href={href} currentResale={proposal?.resale} action={pieceAction}/>}
      {permitted(actor,"publish")&&item.status==="CONFIRMED"&&<form action={pieceAction} className="panel stack">{hidden("publish")}<h3>Publicar no catálogo</h3><p>Confirme que a foto principal está aprovada para exibição pública.</p><button className="button primary">Publicar peça</button></form>}
      {owner&&product?.mode==="consigned"&&product.status==="available"&&<form action={pieceAction} className="panel stack">{hidden("withdraw")}<h3>Retirar da consignação</h3><p>Sem taxa adicional de devolução normal. O proprietário paga o frete.</p><button className="button">Solicitar devolução</button></form>}
      {permitted(actor,"receive")&&item.status==="RETURN_PENDING"&&<form action={pieceAction} className="panel">{hidden("return")}<button className="button">Registrar devolução ao proprietário</button></form>}
    </div></div>
  </div>;
}
