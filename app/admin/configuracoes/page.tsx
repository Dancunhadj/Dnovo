import { notFound,redirect } from "next/navigation";
import { currentUser,permitted } from "../../../lib/auth";
import { one } from "../../../lib/db";
import { commercial } from "../../../lib/workflow";
import { saveSettings } from "../../actions";
import { Notice,PageTitle,TextLink } from "../../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Configurações comerciais",robots:{index:false,follow:false}};
export default async function Settings({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
 const actor=await currentUser();
 if(!actor) redirect("/login");
 if(!permitted(actor,"settings")) notFound();
 const [config,brand,query]=await Promise.all([commercial(),one<{value:{inboundAddress:string}}>("SELECT value FROM settings WHERE key='brand'"),searchParams]);
 return <div className="wrap page"><TextLink href="/admin">Painel administrativo</TextLink><PageTitle title="Configurações comerciais"/><Notice query={query}/>
 <form className="panel fields narrow" action={saveSettings}>
   <label>Validade da proposta em dias<input name="proposalDays" type="number" min={1} max={90} defaultValue={config.proposalDays} required/></label>
   <label>Reserva em minutos<input name="reserveMinutes" type="number" min={1} max={1440} defaultValue={config.reserveMinutes} required/></label>
   <label>Comissão em pontos-base<input name="commissionBps" type="number" min={0} max={10000} defaultValue={config.commissionBps} required/></label>
   <label>Bonificação em pontos-base<input name="bonusBps" type="number" min={0} max={10000} defaultValue={config.bonusBps} required/></label>
   <label>Limite promocional em pontos-base<input name="promoLimitBps" type="number" min={0} max={10000} defaultValue={config.promoLimitBps} required/></label>
   <label>Liberação após entrega em dias<input name="releaseDays" type="number" min={7} max={365} defaultValue={config.releaseDays} required/></label>
   <label>Dias mínimos para sugestão de liquidação<input name="clearanceDays" type="number" min={1} max={1095} defaultValue={config.clearanceDays} required/></label>
   <label>Desconto sugerido em liquidações em pontos-base<input name="clearanceDiscountBps" type="number" min={1} max={9999} defaultValue={config.clearanceDiscountBps} required/></label>
   <label>Curva de estoque próprio<input name="ownCurve" defaultValue={config.ownCurve.join(", ")} required/></label>
   <label>Curva de consignação<input name="consignedCurve" defaultValue={config.consignedCurve.join(", ")} required/></label>
   <p className="muted span-2">Use seis valores separados por vírgulas. Cada 100 pontos-base representa 1%. As curvas consignadas já aceitas são preservadas.</p>
   <label className="span-2">Endereço para envio de peças<textarea name="inboundAddress" maxLength={600} defaultValue={brand.value.inboundAddress}/></label>
   <button className="button primary span-2">Salvar configurações</button>
 </form></div>;
}
