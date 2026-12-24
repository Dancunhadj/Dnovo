import { randomUUID } from "node:crypto";
import { database, one, rows, type Queryable } from "./db";
import { assertPermission, type User } from "./auth";
import { nextSku } from "./sku";
import {
  calculateProposalValues,
  DEFAULT_COIN_DISCOUNT_BPS,
  DEFAULT_COIN_RATE_CENTS,
  DEFAULT_DIRECT_BPS,
  DEFAULT_FLOOR_BPS,
  options,
  share,
  validateTransition,
  type Option,
} from "../domain/rules";
import { notifySubmissionStatus } from "./mailer";
import { noticeNegotiation } from "./commissions";

export type Submission = {id:string; owner_id:string; status:string; name:string; category:string; brand:string; size:string; color:string; material:string; condition:string; description:string; item:string; gender:string; age_group:string; tracking:string; inbound_id:string|null; received_at:string; house?:boolean; details?:Record<string,string>|null};
export type Proposal = {id:string; version:number; resale:number; floor:number; direct:number; commission_bps:number; bonus_bps:number; curve:number[]; expires_at:string; expired:boolean; note:string; terms_version:string};
export type Inspection = {id:string; submission_id:string; operator_id:string; result:string; notes:string; suggested_resale:number|null; created_at:string};
export type Commercial = {
  proposalDays: number;
  reserveMinutes: number;
  commissionBps: number;
  bonusBps: number;
  promoLimitBps: number;
  releaseDays: number;
  clearanceDays: number;
  clearanceDiscountBps: number;
  floorBps: number;
  directBps: number;
  coinRateCents: number;
  coinDiscountBps: number;
  ownCurve: number[];
  consignedCurve: number[];
};
const defaultCommercial: Commercial = {
  proposalDays: 7,
  reserveMinutes: 15,
  commissionBps: 4000,
  bonusBps: 2000,
  promoLimitBps: 3000,
  releaseDays: 7,
  clearanceDays: 90,
  clearanceDiscountBps: 1000,
  floorBps: DEFAULT_FLOOR_BPS,
  directBps: DEFAULT_DIRECT_BPS,
  coinRateCents: DEFAULT_COIN_RATE_CENTS,
  coinDiscountBps: DEFAULT_COIN_DISCOUNT_BPS,
  ownCurve: [0, 500, 1000, 1500, 2000, 3000],
  consignedCurve: [0, 500, 1000, 1500, 2000, 2500],
};
export async function commercial(tx?:Queryable): Promise<Commercial> {
  const row = await one<{value:Partial<Commercial>}>("SELECT value FROM settings WHERE key='commercial'",[],tx);
  return { ...defaultCommercial, ...(row?.value ?? {}) };
}
export async function audit(tx:Queryable, userId:string|null, entity:string, id:string, action:string, detail:object={}) {
  await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,$2,$3,$4,$5)",[userId,entity,id? id : randomUUID(),action,JSON.stringify(detail)],tx);
}
export async function transfer(tx:Queryable, id:string, userId:string, source:string, destination:string, amount:number, reference:string) {
  if (amount > 0) await rows("INSERT INTO ledger VALUES($1,$2,$3,$4,$5,$6,now())",[id,userId,source,destination,amount,reference],tx);
}
export async function balances(userId:string, tx?:Queryable) {
  const accounts = await rows<{account:string;amount:number}>(`SELECT account,sum(amount)::integer amount FROM (
    SELECT destination account,amount FROM ledger WHERE user_id=$1 UNION ALL SELECT origin,-amount FROM ledger WHERE user_id=$1
  ) entries GROUP BY account`,[userId],tx);
  return Object.fromEntries(accounts.map(({account,amount})=>[account,amount]));
}
export function latestProposal(id:string,tx?:Queryable) {
  return one<Proposal>("SELECT *,expires_at<=now() expired FROM proposals WHERE submission_id=$1 ORDER BY version DESC LIMIT 1",[id],tx);
}
export function latestInspection(id:string,tx?:Queryable) {
  return one<Inspection>("SELECT * FROM inspections WHERE submission_id=$1 ORDER BY created_at DESC, id DESC LIMIT 1",[id],tx);
}
async function finalize(tx:Queryable, item:Submission, proposal:Proposal, option:Option) {
  await rows("INSERT INTO agreements(submission_id,proposal_id,option) VALUES($1,$2,$3)",[item.id,proposal.id,option],tx);
  await noticeNegotiation(tx,item,proposal,option);
  if (option==="direct_cash") await transfer(tx,"acquisition:"+item.id,item.owner_id,"company","financial",proposal.direct,item.id);
  if (option==="direct_credit") {
    await transfer(tx,"acquisition:"+item.id,item.owner_id,"company","principal",proposal.direct,item.id);
    await transfer(tx,"acquisition:bonus:"+item.id,item.owner_id,"company","promo",share(proposal.direct,proposal.bonus_bps),item.id);
  }
}
export async function dispatchBatch(user:User,ids:string[],tracking:string,carrier:string) {
  if (!/^[\w -]{4,70}$/.test(tracking)||!ids.length||ids.length>30) throw new Error("Informe peças e um código de rastreamento válido.");
  const outcome = await (await database()).transaction(async tx=>{
    const items=await rows<Submission>(`SELECT id,name,status FROM submissions WHERE id=ANY($1::uuid[]) AND owner_id=$2
      ORDER BY id FOR UPDATE`,[ids,user.id],tx);
    if(items.length!==ids.length||items.some(item=>item.status!=="PROPOSAL_ACCEPTED")) throw new Error("Selecione peças próprias com propostas aceitas.");
    const duplicate=await one("SELECT 1 FROM inbound_shipments WHERE owner_id=$1 AND tracking=$2",[user.id,tracking],tx);
    if(duplicate) throw new Error("Já existe um lote com esse rastreamento.");
    const batch=await one<{id:string}>("INSERT INTO inbound_shipments(owner_id,tracking,carrier) VALUES($1,$2,$3) RETURNING id",[user.id,tracking,carrier],tx);
    for(const item of items) {
      await rows("UPDATE submissions SET status='IN_TRANSIT',inbound_id=$2,tracking=$3 WHERE id=$1",[item.id,batch.id,tracking],tx);
      await audit(tx,user.id,"submission",item.id,"dispatch",{batch:batch.id,from:item.status,to:"IN_TRANSIT"});
    }
    await audit(tx,user.id,"inbound",batch.id,"created",{items:items.length});
    return {batchId:batch.id,items};
  });
  for (const item of outcome.items) {
    void notifySubmissionStatus({
      to: user.email,
      ownerName: user.name,
      pieceId: item.id,
      pieceName: item.name,
      action: "dispatch",
      nextStatus: "IN_TRANSIT",
    });
  }
  return outcome.batchId;
}
export type PieceFields = {name:string;category:string;item:string;gender:string;age_group:string;brand:string;size:string;color:string;material:string;condition:string;description:string;details:Record<string,string>};
/** Cadastra a peça com as fotos. Com `house`, é do próprio brechó: só a equipe pode, vai direto para a loja e não gera contrato nem comissão. */
export async function createPiece(user:User,fields:PieceFields,images:{mime:string;data:Buffer}[],house?:{price:number;cost:number;retail?:number|null}) {
  if(house) {
    if(user.role==="cliente") throw new Error("Você não tem permissão para esta ação.");
    if(!Number.isInteger(house.price)||house.price<=0||house.price>100000000) throw new Error("Informe o preço de venda da peça.");
    if(!Number.isInteger(house.cost)||house.cost<0||house.cost>100000000) throw new Error("Informe um custo válido.");
    if(house.retail!=null&&(!Number.isInteger(house.retail)||house.retail<=house.price||house.retail>100000000)) throw new Error("O valor no varejo precisa ser maior que o preço de venda. Deixe em branco se não souber.");
    if(!images.length) throw new Error("Envie as fotos da peça.");
  }
  return (await database()).transaction(async tx=>{
    const item=await one<{id:string}>(`INSERT INTO submissions(owner_id,name,category,brand,size,color,material,condition,description,details,item,gender,age_group)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,[user.id,fields.name,fields.category,fields.brand,fields.size,fields.color,fields.material,fields.condition,fields.description,JSON.stringify(fields.details),fields.item,fields.gender,fields.age_group],tx);
    const photos:string[]=[];
    for(const [index,image] of images.entries()) photos.push((await one<{id:string}>("INSERT INTO photos(submission_id,mime,data,position) VALUES($1,$2,$3,$4) RETURNING id",[item.id,image.mime,image.data,index],tx)).id);
    await audit(tx,user.id,"submission",item.id,"submitted");
    if(house) {
      const config=await commercial(tx);
      const floor=Math.min(house.price,Math.max(1,share(house.price,config.floorBps),house.cost));
      await rows("UPDATE submissions SET house=true,status='PUBLISHED',received_at=now() WHERE id=$1",[item.id],tx);
      await rows(`INSERT INTO products(slug,sku,submission_id,name,brand,category,size,color,material,condition,description,image,initial_price,price,floor,cost,mode,commission_bps,curve,status,item,gender,age_group,retail_price)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14,$15,'own',0,$16,'available',$17,$18,$19,$20)`,
        [item.id,await nextSku(tx,fields),item.id,fields.name,fields.brand,fields.category,fields.size,fields.color,fields.material,fields.condition,fields.description,"/api/fotos/"+photos[0],house.price,floor,house.cost,JSON.stringify(config.ownCurve),fields.item,fields.gender,fields.age_group,house.retail??null],tx);
      await audit(tx,user.id,"submission",item.id,"publish",{house:true,price:house.price,cost:house.cost});
    }
    return item.id;
  });
}
const permissions:Record<string,string> = {propose:"review",receive:"receive",inspect:"inspect",publish:"publish",return:"receive"};
export async function advance(user:User,id:string,action:string,data:Record<string,string>,images:{mime:string;data:Buffer}[]=[]) {
  if(action==="dispatch") return dispatchBatch(user,[id],data.tracking??"","");
  const outcome = await (await database()).transaction(async tx=>{
    const item = await one<Submission>("SELECT * FROM submissions WHERE id=$1 FOR UPDATE",[id],tx);
    if (!item) throw new Error("Peça indisponível.");
    const permission = permissions[action];
    if (permission) assertPermission(user,permission);
    else if (item.owner_id!==user.id) throw new Error("Peça indisponível.");
    let next:string;
    let auditDetail:Record<string,unknown>|undefined;
    const proposal = await latestProposal(id,tx);
    switch(action) {
      case "propose": {
        next = ["REVISION_REQUIRED","REVISION_SENT"].includes(item.status)?"REVISION_SENT":"PROPOSAL_SENT";
        validateTransition(item.status,next);
        const config = await commercial(tx);
        const resale = Number(data.resale);
        const defaults = calculateProposalValues(resale, config.floorBps, config.directBps);
        const floor = data.floor === undefined || data.floor.trim() === "" ? defaults.floorCents : Number(data.floor);
        const direct = data.direct === undefined || data.direct.trim() === "" ? defaults.directCents : Number(data.direct);
        if (![resale,floor,direct].every(n=>Number.isInteger(n)&&n>0&&n<=100000000) || floor>resale || direct>resale) throw new Error("Valores comerciais inválidos.");
        const note = data.note?.slice(0,1000)||"";
        if (
          proposal &&
          !proposal.expired &&
          item.status === next &&
          proposal.resale === resale &&
          proposal.floor === floor &&
          proposal.direct === direct &&
          (proposal.note || "") === note
        ) {
          return { skipped: true as const };
        }
        if(direct+share(direct,config.bonusBps)>resale) throw new Error("O custo da compra direta em DNovoCoin excede o preço de revenda.");
        await rows(`INSERT INTO proposals(submission_id,version,author_id,resale,floor,direct,commission_bps,bonus_bps,curve,terms_version,note,expires_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'sandbox-v1',$10,now()+make_interval(days=>$11))`,
          [id,(proposal?.version??0)+1,user.id,resale,floor,direct,config.commissionBps,config.bonusBps,JSON.stringify(config.consignedCurve),note,config.proposalDays],tx);
        break;
      }
      case "respond": {
        if (!["PROPOSAL_SENT","REVISION_SENT"].includes(item.status) || !proposal || proposal.id!==data.proposal || (!Object.hasOwn(options,data.option)&&data.option!=="declined")) throw new Error("Proposta indisponível.");
        if (proposal.expired) throw new Error("Proposta expirada.");
        if (data.option!=="declined" && data.terms!=="on") throw new Error("Confirme os termos da proposta.");
        await rows("INSERT INTO acceptances(proposal_id,owner_id,option) VALUES($1,$2,$3)",[proposal.id,user.id,data.option],tx);
        next = item.status==="REVISION_SENT" ? (data.option==="declined"?"RETURN_PENDING":"CONFIRMED") : (data.option==="declined"?"RETURNED":"PROPOSAL_ACCEPTED");
        if(next==="CONFIRMED") await finalize(tx,item,proposal,data.option as Option);
        break;
      }
      case "receive":
        next="RECEIVED";
        await rows("UPDATE submissions SET received_at=now() WHERE id=$1",[id],tx);
        break;
      case "inspect": {
        const result=data.result;
        if (!["approved","divergence","rejected","blocked"].includes(result)||!data.note?.trim()||!item.received_at) throw new Error("Registre o resultado e as observações da inspeção.");
        let suggestedResale:number|null = null;
        if (result==="divergence" && data.suggested_resale!==undefined && data.suggested_resale!=="") {
          const parsed=Number(data.suggested_resale);
          if (!Number.isInteger(parsed)||parsed<=0||parsed>100000000) throw new Error("Informe um novo valor sugerido válido.");
          suggestedResale=parsed;
        }
        next = result==="approved" ? "CONFIRMED" : result==="divergence" ? "REVISION_REQUIRED" : result==="rejected" ? "RETURN_PENDING" : "BLOCKED";
        validateTransition(item.status,next);
        await rows("INSERT INTO inspections(submission_id,operator_id,result,notes,suggested_resale) VALUES($1,$2,$3,$4,$5)",[id,user.id,result,data.note.slice(0,1000),suggestedResale],tx);
        if (images.length>0) {
          const pos=await one<{next_pos:number}>("SELECT COALESCE(MAX(position),-1)::integer + 1 AS next_pos FROM photos WHERE submission_id=$1",[id],tx);
          let nextPos=pos?.next_pos??0;
          for (const image of images) {
            await rows("INSERT INTO photos(submission_id,mime,data,position,stage) VALUES($1,$2,$3,$4,'inspection')",[id,image.mime,image.data,nextPos++],tx);
          }
        }
        if(next==="CONFIRMED") {
          const acceptance=proposal && await one<{option:Option}>("SELECT option FROM acceptances WHERE proposal_id=$1",[proposal.id],tx);
          if(!acceptance || !proposal) throw new Error("Aceite indisponível.");
          await finalize(tx,item,proposal,acceptance.option);
        }
        auditDetail={from:item.status,to:next,result,suggested_resale:suggestedResale,photos:images.length};
        break;
      }
      case "publish": {
        next="PUBLISHED";
        validateTransition(item.status,next);
        const agreement = await one<{id:string;option:Option}>("SELECT id,option FROM agreements WHERE submission_id=$1",[id],tx);
        const inspection = await one<{result:string}>("SELECT result FROM inspections WHERE submission_id=$1 ORDER BY created_at DESC, id DESC LIMIT 1",[id],tx);
        const photo = await one<{id:string}>("SELECT id FROM photos WHERE submission_id=$1 ORDER BY CASE WHEN stage='submission' THEN 0 ELSE 1 END, position LIMIT 1",[id],tx);
        if (!item.received_at||!agreement||!proposal||!inspection||!(inspection.result==="approved"||(inspection.result==="divergence"&&proposal.version>1))||!photo) throw new Error("Recebimento, inspeção, contrato e foto são obrigatórios.");
        const mode=agreement.option.startsWith("consign")?"consigned":"own";
        const config=await commercial(tx);
        await rows(`INSERT INTO products(slug,sku,submission_id,agreement_id,owner_id,name,brand,category,size,color,material,condition,description,image,initial_price,price,floor,cost,mode,commission_bps,curve,status,item,gender,age_group)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15,$16,$17,$18,$19,$20,'available',$21,$22,$23)`,
          [id,await nextSku(tx,item),id,agreement.id,item.owner_id,item.name,item.brand,item.category,item.size,item.color,item.material,item.condition,item.description,"/api/fotos/"+photo.id,proposal.resale,Math.max(proposal.floor,mode==="own"?proposal.direct+(agreement.option==="direct_credit"?share(proposal.direct,proposal.bonus_bps):0):0),mode==="own"?proposal.direct+(agreement.option==="direct_credit"?share(proposal.direct,proposal.bonus_bps):0):0,mode,proposal.commission_bps,JSON.stringify(mode==="own"?config.ownCurve:proposal.curve),item.item??"",item.gender??"",item.age_group??""],tx);
        break;
      }
      case "withdraw": {
        next="RETURN_PENDING";
        const product = await one<{id:string;mode:string;status:string}>("SELECT id,mode,status FROM products WHERE submission_id=$1 FOR UPDATE",[id],tx);
        if(product?.mode!=="consigned"||product.status!=="available") throw new Error("Esta peça não está disponível para retirada.");
        await rows("UPDATE products SET status='withdrawn' WHERE id=$1",[product.id],tx);
        break;
      }
      case "return":
        next="RETURNED";
        break;
      default: throw new Error("Ação inválida.");
    }
    validateTransition(item.status,next);
    await rows("UPDATE submissions SET status=$2 WHERE id=$1",[id,next],tx);
    await audit(tx,user.id,"submission",id,action,auditDetail??{from:item.status,to:next});
    const owner = await one<{email:string;name:string}>("SELECT email,name FROM users WHERE id=$1",[item.owner_id],tx);
    return { skipped: false as const, owner, pieceName: item.name, next };
  });
  if (outcome && !outcome.skipped && outcome.owner) {
    void notifySubmissionStatus({
      to: outcome.owner.email,
      ownerName: outcome.owner.name,
      pieceId: id,
      pieceName: outcome.pieceName,
      action,
      nextStatus: outcome.next,
    });
  }
}
