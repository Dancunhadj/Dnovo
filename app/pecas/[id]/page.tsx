import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { z } from "zod";
import { currentUser, permitted } from "../../../lib/auth";
import { one, rows } from "../../../lib/db";
import { commercial, latestInspection, latestProposal, type Submission } from "../../../lib/workflow";
import { OWNER_STATUS_SQL, STAFF_STATUS_SQL, releaseExpiredReservations } from "../../../lib/shop";
import { listCashbackPromotions } from "../../../lib/cashback";
import { brl, centsToCoins, date, describeDepreciationCurve, dnovoCoinFromPrice, formatCoins, options, share, statusNames } from "../../../domain/rules";
import { listMeasures } from "../../../domain/measures";
import { formatBpsPercent } from "../../../lib/money";
import { assignCashbackAction, pieceAction } from "../../actions";
import { Notice, PageTitle, PieceImage, Status, TextLink } from "../../ui";
import { SubmitButton } from "../../submit-button";
import { readProfile } from "../../../domain/customer";
import { SellerShippingCalculator } from "../../shipping-calculator";
import { InspectionForm } from "./inspection-form";
import { ProposalForm } from "./proposal-form";
export const dynamic="force-dynamic";
export const metadata={title:"Detalhes da peça",robots:{index:false,follow:false}};
export default async function Piece({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|undefined>>}) {
  const [actor,{id},query]=await Promise.all([currentUser(),params,searchParams]);
  if(!actor) redirect("/login");
  if(!z.uuid().safeParse(id).success) notFound();
  const item=await one<Submission>("SELECT * FROM submissions WHERE id=$1",[id]);
  const owner=item?.owner_id===actor.id;
  if(!item||(!owner&&!["review","receive","inspect","publish"].some(p=>permitted(actor,p)))) notFound();
  // A equipe vê a situação do anúncio (aguardando pagamento, vendida); a cliente continua vendo a etapa da peça.
  // Peça excluída aparece como "Excluída" para as duas.
  const staff=actor.role!=="cliente";
  if(staff) await releaseExpiredReservations();
  const shownStatus=(await one<{status:string}>(`SELECT ${staff?STAFF_STATUS_SQL:OWNER_STATUS_SQL} status FROM submissions s WHERE s.id=$1`,[id]))?.status??item.status;
  const [proposal,inspection,photos,timeline,brand,product,config,cashbackPromos,ficha]=await Promise.all([
    latestProposal(id),latestInspection(id),rows<{id:string;stage:string}>("SELECT id,stage FROM photos WHERE submission_id=$1 ORDER BY position",[id]),
    rows<{action:string;created_at:string}>("SELECT action,created_at FROM audit WHERE entity_id=$1 ORDER BY created_at",[id]),
    one<{value:{inboundAddress:string}}>("SELECT value FROM settings WHERE key='brand'"),
    one<{id:string;slug:string;mode:string;status:string;price:number;cashback_promotion_id:string|null}>("SELECT id,slug,mode,status,price,cashback_promotion_id FROM products WHERE submission_id=$1",[id]),
    commercial(),
    permitted(actor,"pricing")?listCashbackPromotions():Promise.resolve([]),
    owner?one<{profile:unknown}>("SELECT profile FROM users WHERE id=$1",[actor.id]):null,
  ]);
  const submissionPhotos=photos.filter(p=>p.stage!=="inspection");
  const inspectionPhotos=photos.filter(p=>p.stage==="inspection");
  const isRevisionFromInspection = item.status === "REVISION_REQUIRED" && Boolean(inspection?.suggested_resale);
  const initialResale = isRevisionFromInspection ? (inspection?.suggested_resale ?? undefined) : proposal?.resale;
  const initialFloor = isRevisionFromInspection ? undefined : proposal?.floor;
  const initialDirect = isRevisionFromInspection ? undefined : proposal?.direct;
  const href="/pecas/"+id;
  const hidden=(action:string)=><><input type="hidden" name="id" value={id}/><input type="hidden" name="back" value={href}/><input type="hidden" name="action" value={action}/></>;
  const proposalActive=Boolean(proposal&&!proposal.expired&&["PROPOSAL_SENT","REVISION_SENT"].includes(item.status));
  const quote=proposal?proposal.resale-share(proposal.resale,proposal.commission_bps):0;
  const stageIndex=(({SUBMITTED:0,PROPOSAL_SENT:1,PROPOSAL_ACCEPTED:2,IN_TRANSIT:2,RECEIVED:3,REVISION_REQUIRED:3,REVISION_SENT:3,CONFIRMED:4,PUBLISHED:4} as Record<string,number>)[item.status]??0);
  const steps=["1. Cadastro","2. Proposta","3. Envio","4. Inspeção","5. Publicada"];
  return <div className="wrap page"><TextLink href={owner?"/conta":"/admin"}>{owner?"Minha conta":"Painel administrativo"}</TextLink><PageTitle kicker={item.category.toUpperCase()} title={item.name}><p>{item.brand} · {item.size} · {item.condition}</p></PageTitle><Notice query={query}/>
    {item.house?<p className="muted">Peça do brechó · estoque próprio, sem comissão</p>:<div className="stepper" aria-label="Progresso da peça">{steps.map((label,idx)=><div key={label} className={"stepper-item"+(idx<stageIndex?" done":idx===stageIndex?" current":"")}>{label}</div>)}</div>}
    <div className="detail"><div>
      <div className="panel"><Status value={shownStatus}/><p>{item.description}</p>{listMeasures(item.details).length>0&&<p>Medidas: {listMeasures(item.details).map(([label,value])=>label+" "+value).join(" · ")}</p>}{item.tracking&&<p>Rastreamento: <strong>{item.tracking}</strong></p>}{item.inbound_id&&<p>Lote: <code>{item.inbound_id}</code></p>}{product&&product.status!=="withdrawn"&&<p><Link href={"/produto/"+product.slug}>Ver anúncio · {brl(product.price)} ({dnovoCoinFromPrice(product.price,config)})</Link></p>}
      <div className="inline">{submissionPhotos.map((p,i)=><a key={p.id} href={"/api/fotos/"+p.id} className="thumb private-thumb" aria-label={"Abrir foto "+(i+1)}><PieceImage src={"/api/fotos/"+p.id} name={"Foto "+(i+1)}/></a>)}</div></div>
      {inspection&&<section className="panel stack"><h3>Última inspeção física</h3><div><Status value={inspection.result}/> <span className="muted">· {date(inspection.created_at)}</span></div><p>{inspection.notes}</p>{inspection.suggested_resale&&<p>Novo valor sugerido: <strong>{brl(inspection.suggested_resale)}</strong></p>}{inspectionPhotos.length>0&&<div className="inline">{inspectionPhotos.map((p,i)=><a key={p.id} href={"/api/fotos/"+p.id} className="thumb private-thumb" aria-label={"Abrir foto da inspeção "+(i+1)}><PieceImage src={"/api/fotos/"+p.id} name={"Foto da inspeção "+(i+1)}/></a>)}</div>}</section>}
      <section className="panel"><h3>Linha do tempo</h3><ol className="timeline">{timeline.map((e,i)=><li key={i}><strong>{statusNames[e.action]??({"respond":"Resposta registrada","withdraw":"Retirada solicitada","return":"Devolução registrada"} as Record<string,string>)[e.action]??e.action}</strong> · {date(e.created_at)}</li>)}</ol></section>
    </div><div>
      {proposal&&<section className="panel"><h3>Proposta · versão {proposal.version}</h3><p>Válida até {date(proposal.expires_at)} · revenda estimada de {brl(proposal.resale)}</p><p>Preço mínimo consignado {brl(proposal.floor)} · comissão {proposal.commission_bps/100}% · bonificação {proposal.bonus_bps/100}%</p>
        <div className="curve-box"><strong>Curva de desconto conforme o tempo anunciado</strong><p>A partir da primeira publicação válida no site, o preço anunciado pode receber descontos acumulados sobre o valor inicial (não cumulativos entre faixas), respeitando sempre o preço mínimo autorizado de {brl(proposal.floor)}.</p><div className="curve-list">{describeDepreciationCurve(proposal.curve,proposal.resale,proposal.floor).map((step)=><div className="curve-item" key={step.period}><span>{step.period}</span><span><strong>{step.discountPercent}% de desconto</strong>{typeof step.priceCents==="number"?` · venda estimada ${brl(step.priceCents)}`:""}</span></div>)}</div></div>
        {proposal.note&&<p>{proposal.note}</p>}
        <dl>{[proposal.direct,proposal.direct+share(proposal.direct,proposal.bonus_bps),quote,quote+share(quote,proposal.bonus_bps)].map((value,i)=><div className="row" key={i}><dt>{Object.values(options)[i]}</dt><dd>{i%2===1?`${formatCoins(centsToCoins(value,config.coinRateCents))} (${brl(value)})`:brl(value)}</dd></div>)}</dl>
        {owner&&proposalActive&&<form className="stack" action={pieceAction}>{hidden("respond")}<input type="hidden" name="proposal" value={proposal.id}/><label>Modalidade<select name="option">{Object.entries(options).map(([key,label])=><option value={key} key={key}>{label}</option>)}<option value="declined">Recusar proposta</option></select></label><label><input type="checkbox" name="terms"/>Aceito os <Link href="/termos">termos {proposal.terms_version}</Link> ao escolher uma modalidade.</label><SubmitButton>Registrar escolha</SubmitButton></form>}
      </section>}
      {owner&&(item.status==="PROPOSAL_ACCEPTED"||(proposalActive&&item.status==="PROPOSAL_SENT"))&&<SellerShippingCalculator initialCep={readProfile(ficha?.profile).postal}/>}
      {permitted(actor,"review")&&["SUBMITTED","PROPOSAL_SENT","REVISION_REQUIRED","REVISION_SENT"].includes(item.status)&&<ProposalForm id={id} href={href} isRevision={isRevisionFromInspection} inspectionSuggestedResale={inspection?.suggested_resale} initialResale={initialResale} initialFloor={initialFloor} initialDirect={initialDirect} initialNote={proposal?.note??""} floorBps={config.floorBps} directBps={config.directBps} action={pieceAction}/>}
      {permitted(actor,"pricing")&&product&&product.status!=="withdrawn"&&<form action={assignCashbackAction} className="panel stack"><input type="hidden" name="products" value={product.id}/><input type="hidden" name="back" value={href}/><h3>Promoção de cashback</h3><label>Campanha aplicada<select name="promotionId" defaultValue={product.cashback_promotion_id??""}><option value="">Sem promoção de cashback</option>{cashbackPromos.filter(p=>p.active||p.id===product.cashback_promotion_id).map(p=><option key={p.id} value={p.id}>{p.name} — comprou {brl(p.min_amount)}, ganhou {formatBpsPercent(p.cashback_bps)}% {!p.active?"(pausada)":""}</option>)}</select></label><SubmitButton className="button">Salvar cashback na peça</SubmitButton><TextLink href="/admin/cashback">Gerenciar promoções em lote</TextLink></form>}
      {owner&&item.status==="PROPOSAL_ACCEPTED"&&<form action={pieceAction} className="panel stack">{hidden("dispatch")}<h3>Enviar a peça</h3><p>Compre a etiqueta aqui no site, imprima e veja onde postar perto de você.</p><Link className="button primary" href="/envios">Comprar etiqueta de envio</Link><p className="muted">Se preferir enviar por conta própria, registre o rastreamento.</p><p>Identifique a embalagem com o código {id}. O envio até o D Novo é por sua conta.</p><p>{brand?.value.inboundAddress||"Endereço de recebimento pendente de configuração. Use dados fictícios no sandbox."}</p><label>Código de rastreamento<input name="tracking" required/></label><SubmitButton className="button">Registrar rastreamento</SubmitButton></form>}
      {permitted(actor,"receive")&&item.status==="IN_TRANSIT"&&<form action={pieceAction} className="panel">{hidden("receive")}<SubmitButton>Confirmar recebimento físico</SubmitButton></form>}
      {permitted(actor,"inspect")&&item.status==="RECEIVED"&&<InspectionForm id={id} href={href} currentResale={proposal?.resale} action={pieceAction}/>}
      {permitted(actor,"publish")&&item.status==="CONFIRMED"&&<form action={pieceAction} className="panel stack">{hidden("publish")}<h3>Publicar no catálogo</h3><p>Confirme que a foto principal está aprovada para exibição pública.</p><SubmitButton>Publicar peça</SubmitButton></form>}
      {owner&&product?.mode==="consigned"&&product.status==="available"&&<form action={pieceAction} className="panel stack">{hidden("withdraw")}<h3>Retirar da consignação</h3><p>Sem taxa adicional de devolução normal. O proprietário paga o frete.</p><SubmitButton className="button">Solicitar devolução</SubmitButton></form>}
      {permitted(actor,"receive")&&item.status==="RETURN_PENDING"&&<form action={pieceAction} className="panel">{hidden("return")}<SubmitButton className="button">Registrar devolução ao proprietário</SubmitButton></form>}
    </div></div>
  </div>;
}
