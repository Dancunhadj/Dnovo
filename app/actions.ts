"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { processUploadedPhotos } from "../lib/images";
import { completePasswordReset, createPasswordReset, currentUser, endSession, hashPassword, startSession, verifyPassword, assertPermission, type User } from "../lib/auth";
import { database, one, rows } from "../lib/db";
import { advance, audit, balances, commercial, createPiece, dispatchBatch, transfer } from "../lib/workflow";
import { addToCart, confirmPayment, fulfill, initiateMercadoPagoCheckout, deleteProduct, reprice, reserve, updateProduct, type Order } from "../lib/shop";
import { ageGroups, conditions, genders, pieceOrigins, share } from "../domain/rules";
import { addCategory, addItem, isCatalogPair, removeCategory, removeItem, renameCategory, renameItem } from "../lib/catalog";
import { sendMail, testSmtp } from "../lib/mailer";
import { sendNewsletterWelcome, subscribeEmail, unsubscribeToken } from "../lib/newsletter";
import { createWelcomeCoupon } from "../lib/coupons";
import { accountWelcome } from "../lib/welcome-emails";
import { parseMeasures } from "../domain/measures";
import { parseProfile, ProfileError } from "../domain/customer";
import { parseBrlToCents, parsePercentToBps } from "../lib/money";
import { createHash, randomUUID } from "node:crypto";

const text = (min=1,max=200) => z.string().trim().min(min).max(max);
const uuid = z.uuid();
const emailSchema = z.email().max(254).transform(v=>v.toLowerCase());
async function user() { const value=await currentUser(); if(!value) throw new Error("Entre na sua conta para continuar."); return value; }
function fail(error:unknown) {
  if(error instanceof z.ZodError) return "Confira os campos obrigatórios e os formatos informados.";
  if(error instanceof ProfileError) return error.message;
  if(error instanceof Error && !("code" in error)) return error.message;
  return "Não foi possível concluir a operação. Tente novamente.";
}
function safeRoute(path:string) { return /^\/(?!\/)[a-z0-9/.-]*$/i.test(path)?path:"/conta"; }
function result(path:string,key:string,message:string):never {
  const [base,query=""]=path.split("?");
  const params=new URLSearchParams(query); params.delete("ok"); params.delete("erro"); params.set(key,message);
  redirect(safeRoute(base)+"?"+params);
}

async function limitAttempts(key:string,max:number) {
  const rate=await one<{count:number}>(`INSERT INTO attempts VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET
      count=CASE WHEN attempts.until<=now() THEN 1 ELSE attempts.count+1 END,
      until=CASE WHEN attempts.until<=now() THEN now()+interval '15 minutes' ELSE attempts.until END RETURNING count`,[key]);
  if(rate.count>max) throw new Error("Aguarde alguns minutos antes de tentar novamente.");
}

export async function authenticate(form:FormData) {
  const register=form.get("mode")==="register";
  const path=register?"/cadastro":"/login";
  try {
    const email=emailSchema.parse(form.get("email"));
    const password=text(register?8:1,128).parse(form.get("password"));
    const key=createHash("sha256").update(email).digest("hex");
    await limitAttempts(key,12);
    let id:string;
    if(register) {
      const name=text(2,100).parse(form.get("name"));
      if(email.endsWith("@demo.dnovo.test")) throw new Error("Use um endereço de e-mail pessoal.");
      const {profile,marketing}=parseProfile(form);
      const account=await one<{id:string}>("INSERT INTO users(email,name,password,profile,marketing_opt_in,marketing_opt_in_at) VALUES($1,$2,$3,$4,$5,CASE WHEN $5 THEN now() END) ON CONFLICT(email) DO NOTHING RETURNING id",[email,name,await hashPassword(password),JSON.stringify(profile),marketing]);
      if(!account) throw new Error("Não foi possível criar a conta com este e-mail.");
      id=account.id;
      // O cupom não pode impedir o cadastro: se falhar, o e-mail segue sem ele.
      const coupon=await createWelcomeCoupon(id).catch(error=>{ console.error("[dnovo:cupom] Boas-vindas sem cupom.",error); return undefined; });
      after(()=>sendMail({to:email,...accountWelcome(name,coupon)}));
      void sendMail({
        to: "site@dnovo.com.br",
        subject: "Novo usuário cadastrado — D Novo",
        text: `Novo cadastro realizado: ${name} (${email}).`,
      });
    } else {
      const account=await one<User & {password:string}>("SELECT * FROM users WHERE email=$1",[email]);
      if(!await verifyPassword(password,account?.password)) throw new Error("E-mail ou senha inválidos.");
      id=account.id;
    }
    await startSession(id);
  } catch(error) { result(path,"erro",fail(error)); }
  redirect("/conta");
}
export async function saveProfile(form:FormData) {
  try {
    const actor=await user();
    const name=text(2,100).parse(form.get("name"));
    const {profile,marketing}=parseProfile(form);
    await rows("UPDATE users SET name=$2,profile=$3,marketing_opt_in_at=CASE WHEN $4 AND NOT marketing_opt_in THEN now() WHEN $4 THEN marketing_opt_in_at END,marketing_opt_in=$4 WHERE id=$1",[actor.id,name,JSON.stringify(profile),marketing]);
  } catch(error) { result("/meus-dados","erro",fail(error)); }
  result("/meus-dados","ok","Seus dados foram atualizados.");
}
export async function changePassword(form:FormData) {
  try {
    const actor=await user();
    const current=String(form.get("current")??"");
    const password=text(8,128).parse(form.get("password"));
    if(password!==String(form.get("confirm")??"")) throw new Error("As senhas informadas não coincidem.");
    const account=await one<{password:string}>("SELECT password FROM users WHERE id=$1",[actor.id]);
    if(!await verifyPassword(current,account?.password)) throw new Error("A senha atual está incorreta.");
    await rows("UPDATE users SET password=$2 WHERE id=$1",[actor.id,await hashPassword(password)]);
    await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,'user',$1,'password.change','{}')",[actor.id]);
  } catch(error) { result("/meus-dados","erro",fail(error)); }
  result("/meus-dados","ok","Senha alterada com sucesso.");
}
export async function logout() { await endSession(); redirect("/"); }

export async function requestPasswordReset(form: FormData) {
  try {
    const email = emailSchema.parse(form.get("email"));
    await createPasswordReset(email);
  } catch (error) {
    result("/recuperar-senha", "erro", fail(error));
  }
  result("/recuperar-senha", "ok", "Se o e-mail estiver cadastrado, enviaremos as instruções de recuperação.");
}

export async function resetPassword(form: FormData) {
  const token = String(form.get("token") ?? "");
  try {
    const password = text(8, 128).parse(form.get("password"));
    const confirm = String(form.get("confirm") ?? "");
    if (password !== confirm) throw new Error("As senhas informadas não coincidem.");
    await completePasswordReset(token, password);
  } catch (error) {
    const params = new URLSearchParams({ erro: fail(error) });
    if (token) params.set("token", token);
    redirect("/recuperar-senha?" + params.toString());
  }
  result("/login", "ok", "Senha redefinida com sucesso. Entre com a nova senha.");
}

export async function submitPiece(form:FormData):Promise<{error:string}|void> {
  let id:string;
  const house=form.get("origin")===pieceOrigins[0];
  try {
    const actor=await user();
    if(house&&actor.role==="cliente") throw new Error("Você não tem permissão para esta ação.");
    const fields=z.object({name:text(2),category:text(1,60),item:text(1,100),gender:z.enum(genders),age_group:z.enum(ageGroups),brand:text(),size:text(),color:text(),material:text(),condition:z.enum(conditions),description:text(4,2000)}).parse(Object.fromEntries(form));
    if(!(await isCatalogPair(fields.category,fields.item))) throw new Error("Escolha um item da categoria selecionada.");
    const photo=(key:string)=>form.getAll(key).filter((p):p is File=>p instanceof File&&p.size>0);
    const main=["photo_front","photo_back"].map(photo);
    if(main.some(files=>files.length!==1)) throw new Error("Envie as fotos de frente e costas.");
    const tag=photo("photo_tag").slice(0,1);
    const extras=photo("photos_extra");
    if(extras.length>3) throw new Error("Envie no máximo 3 fotos extras (6 no total).");
    const buffers=await processUploadedPhotos([...main.flat(),...tag,...extras],{min:2,max:6});
    const details={...Object.fromEntries(["usage","flaws","documents"].map(k=>[k,String(form.get(k)??"").trim().slice(0,1000)])),...parseMeasures(form)};
    id=await createPiece(actor,{...fields,details},buffers,house?{price:parseBrlToCents(form.get("price")),cost:parseBrlToCents(form.get("cost")),retail:parseBrlToCents(form.get("retail_price"))||null}:undefined);
    void sendMail({
      to: "site@dnovo.com.br",
      subject: `Nova peça cadastrada: ${fields.name}`,
      text: `Peça "${fields.name}" (${fields.category}, ${fields.brand}) cadastrada por ${actor.name} (${actor.email}).`,
    });
  } catch(error) { return { error: fail(error) }; }
  if(house) result("/pecas/"+id,"ok","Peça do brechó publicada na loja, sem comissão.");
  redirect("/pecas/"+id);
}
export async function pieceAction(form:FormData) {
  const path=safeRoute(String(form.get("back")??"/conta"));
  let toShip=false;
  try {
    const values=Object.fromEntries([...form.entries()].filter((entry):entry is [string,string]=>typeof entry[1]==="string"));
    for (const key of ["resale", "floor", "direct"] as const) {
      if (key in values) {
        values[key] = values[key].trim() ? String(parseBrlToCents(values[key])) : "";
      }
    }
    if ("suggested_resale" in values) {
      if (values.suggested_resale.trim()) {
        values.suggested_resale = String(parseBrlToCents(values.suggested_resale));
      } else if (values.action === "inspect" && values.result === "divergence") {
        values.suggested_resale = "0";
      }
    }
    const inspectionPhotos = values.action === "inspect"
      ? await processUploadedPhotos(
          form.getAll("photos").filter((p): p is File => p instanceof File && p.size > 0),
          { min: 0, max: 6 },
        )
      : [];
    await advance(await user(),uuid.parse(values.id),values.action,values,inspectionPhotos);
    // Valor aprovado: a vendedora segue direto para simular o frete e escolher o envio.
    toShip=values.action==="respond"&&(await one<{status:string}>("SELECT status FROM submissions WHERE id=$1",[values.id]))?.status==="PROPOSAL_ACCEPTED";
  } catch(error) { result(path,"erro",fail(error)); }
  if(toShip) result("/envios","ok","Valor aprovado. Agora escolha como enviar a peça.");
  result(path,"ok","Etapa registrada.");
}
export async function productAction(form:FormData) {
  const path=safeRoute(String(form.get("back")??"/comprar"));
  const actor=await currentUser();
  if(!actor) redirect("/login");
  try {
    const id=uuid.parse(form.get("id"));
    const action=z.enum(["favorite","unfavorite","add","remove"]).parse(form.get("action"));
    if(action==="favorite") await rows("INSERT INTO favorites SELECT $1,id FROM products WHERE id=$2 ON CONFLICT DO NOTHING",[actor.id,id]);
    if(action==="unfavorite") await rows("DELETE FROM favorites WHERE user_id=$1 AND product_id=$2",[actor.id,id]);
    if(action==="add") {
      await addToCart(actor,id);
    }
    if(action==="remove") await rows("DELETE FROM cart WHERE user_id=$1 AND product_id=$2",[actor.id,id]);
  } catch(error) { result(path,"erro",fail(error)); }
  if(form.get("action")==="add"||form.get("action")==="remove") redirect("/carrinho");
  result(path,"ok","Favoritos atualizados.");
}
export async function checkout(form:FormData) {
  let id:string;
  try {
    const data=z.object({recipient:text(2,100),postal:z.string().regex(/^\d{5}-?\d{3}$/),street:text(),city:text(),region:z.string().regex(/^[A-Za-z]{2}$/),terms:z.literal("on")}).parse(Object.fromEntries(form));
    const service=form.get("shipping_service");
    const coupon=String(form.get("coupon")??"").trim();
    id=await reserve(await user(),data,form.get("credits")==="on",typeof service==="string"&&service?service:undefined,coupon||undefined);
  } catch(error) { result("/checkout","erro",fail(error)); }
  redirect("/pedidos/"+id);
}
export async function orderAction(form:FormData) {
  const path=safeRoute(String(form.get("back")??"/conta"));
  let redirectUrl:string|null=null;
  try {
    const actor=await user();
    const id=uuid.parse(form.get("id"));
    const action=z.enum(["pay","pay_mp","pay_credits","ship","deliver","release"]).parse(form.get("action"));
    if(action==="pay") {
      const order=await one<Order>("SELECT external_amount FROM orders WHERE id=$1 AND user_id=$2",[id,actor.id]);
      if(!order) throw new Error("Pedido indisponível.");
      await confirmPayment(id,"browser-sandbox:"+id,order.external_amount,actor.id);
    } else if(action==="pay_credits") {
      const order=await one<Order>("SELECT external_amount FROM orders WHERE id=$1 AND user_id=$2",[id,actor.id]);
      if(!order||order.external_amount!==0) throw new Error("Este pedido exige pagamento complementar.");
      await confirmPayment(id,"credits:"+id,0,actor.id,{provider:"credits"});
    } else if(action==="pay_mp") {
      redirectUrl=await initiateMercadoPagoCheckout(actor,id);
    } else await fulfill(actor,id,action,String(form.get("tracking")??""));
  } catch(error) { result(path,"erro",fail(error)); }
  if(redirectUrl) redirect(redirectUrl);
  result(path,"ok","Pedido atualizado.");
}
export async function subscribe(_previous:{ok:boolean;message:string}|null,form:FormData) {
  try {
    const email=emailSchema.parse(form.get("email"));
    const ip=(await headers()).get("x-forwarded-for")?.split(",")[0].trim();
    if(ip) await limitAttempts(createHash("sha256").update("newsletter:"+ip).digest("hex"),10);
    const token=await subscribeEmail(email);
    if(token) after(()=>sendNewsletterWelcome(email,token));
  } catch(error) { return {ok:false,message:error instanceof z.ZodError?"Informe um e-mail válido.":fail(error)}; }
  return {ok:true,message:"Inscrição realizada."};
}
export async function unsubscribe(form:FormData) {
  const code=String(form.get("codigo")??"");
  try { await unsubscribeToken(uuid.parse(code)); }
  catch(error) { result("/newsletter/sair","erro",error instanceof z.ZodError?"Link de cancelamento inválido.":fail(error)); }
  result("/newsletter/sair","ok","Inscrição cancelada. Você não receberá mais a newsletter.");
}
export async function walletAction(form:FormData) {
  try {
    const actor=await user();
    const amount=z.number().int().min(100).max(100000000).parse(parseBrlToCents(form.get("amount")));
    await (await database()).transaction(async tx=>{
      await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE",[actor.id],tx);
      if(((await balances(actor.id,tx)).financial??0)<amount) throw new Error("Saldo financeiro insuficiente.");
      const id=randomUUID();
      await transfer(tx,"convert:"+id,actor.id,"financial","principal",amount,id);
      await transfer(tx,"convert:bonus:"+id,actor.id,"company","promo",share(amount,(await commercial(tx)).bonusBps),id);
      await audit(tx,actor.id,"wallet",id,"conversion",{amount});
    });
  } catch(error) { result("/carteira","erro",fail(error)); }
  result("/carteira","ok","Conversão registrada.");
}
export async function runPrices() {
  try { const actor=await user(); assertPermission(actor,"pricing"); await reprice(actor.id); }
  catch(error) { result("/admin","erro",fail(error)); }
  result("/admin","ok","Preços recalculados.");
}
export async function testEmailAction(form: FormData) {
  let outcome;
  try {
    const actor = await user();
    assertPermission(actor, "settings");
    const raw = String(form.get("email") ?? "").trim();
    const to = raw ? emailSchema.parse(raw) : actor.email;
    outcome = await testSmtp(to);
  } catch (error) {
    result("/admin/configuracoes", "erro", fail(error));
  }
  result("/admin/configuracoes", outcome.ok ? "ok" : "erro", `Teste de e-mail (${outcome.step}): ${outcome.detail}`);
}

export async function saveSettings(form: FormData) {
  const rawTab = String(form.get("aba") ?? "dnovocoin");
  const aba = ["dnovocoin", "calculos", "operacao"].includes(rawTab) ? rawTab : "dnovocoin";
  try {
    const actor = await user();
    assertPermission(actor, "settings");

    const readBps = (percentField: string, legacyBpsField: string) => {
      const pctRaw = form.get(percentField);
      if (pctRaw !== null && String(pctRaw).trim() !== "") return parsePercentToBps(pctRaw);
      const bpsRaw = form.get(legacyBpsField);
      return bpsRaw !== null && String(bpsRaw).trim() !== "" ? Number(bpsRaw) : Number.NaN;
    };

    const readCurve = (prefix: string, legacyField: string) => {
      const perBand = Array.from({ length: 6 }, (_, index) => form.get(`${prefix}_${index}`));
      if (perBand.every((entry) => entry !== null && String(entry).trim() !== "")) {
        return perBand.map((entry) => parsePercentToBps(entry));
      }
      return String(form.get(legacyField) ?? "").split(",").map((v) => Number(v.trim()));
    };

    const rawCoinRate = form.get("coinRate");
    const coinRateCents = rawCoinRate !== null && String(rawCoinRate).trim() !== ""
      ? parseBrlToCents(rawCoinRate)
      : Number(form.get("coinRateCents") ?? 100);

    const data = z.object({
      inboundAddress: z.string().trim().max(600),
      proposalDays: z.coerce.number().int().min(1).max(90),
      reserveMinutes: z.coerce.number().int().min(1).max(1440),
      commissionBps: z.number().int().min(0).max(10000),
      bonusBps: z.number().int().min(0).max(10000),
      promoLimitBps: z.number().int().min(0).max(10000),
      releaseDays: z.coerce.number().int().min(7).max(365),
      clearanceDays: z.coerce.number().int().min(1).max(1095),
      clearanceDiscountBps: z.number().int().min(1).max(9999),
      floorBps: z.number().int().min(100).max(10000),
      directBps: z.number().int().min(100).max(10000),
      coinRateCents: z.number().int().min(1).max(1000000),
      coinDiscountBps: z.number().int().min(0).max(9000),
    }).parse({
      inboundAddress: form.get("inboundAddress") ?? "",
      proposalDays: form.get("proposalDays"),
      reserveMinutes: form.get("reserveMinutes"),
      commissionBps: readBps("commissionPercent", "commissionBps"),
      bonusBps: readBps("bonusPercent", "bonusBps"),
      promoLimitBps: readBps("promoLimitPercent", "promoLimitBps"),
      releaseDays: form.get("releaseDays"),
      clearanceDays: form.get("clearanceDays"),
      clearanceDiscountBps: readBps("clearanceDiscountPercent", "clearanceDiscountBps"),
      floorBps: readBps("floorPercent", "floorBps"),
      directBps: readBps("directPercent", "directBps"),
      coinRateCents,
      coinDiscountBps: readBps("coinDiscountPercent", "coinDiscountBps"),
    });

    if (data.directBps + share(data.directBps, data.bonusBps) > 10000) {
      throw new Error("A compra direta somada à bonificação em DNovoCoin não pode ultrapassar 100% da revenda.");
    }

    const curve = z
      .array(z.number().int().min(0).max(10000))
      .length(6)
      .refine((steps) => steps.every((step, i) => !i || step >= steps[i - 1]), "Use descontos acumulados crescentes.");
    const ownCurve = curve.parse(readCurve("ownCurve", "ownCurve"));
    const consignedCurve = curve.parse(readCurve("consignedCurve", "consignedCurve"));
    const { inboundAddress, ...commercialFields } = data;
    const configured = { ...commercialFields, ownCurve, consignedCurve };
    await (await database()).transaction(async (tx) => {
      await rows("SELECT key FROM settings WHERE key IN ('brand','commercial') ORDER BY key FOR UPDATE", [], tx);
      const before = await commercial(tx);
      await rows("UPDATE settings SET value=$1 WHERE key='commercial'", [JSON.stringify(configured)], tx);
      await rows("UPDATE settings SET value=jsonb_set(value,'{inboundAddress}',to_jsonb($1::text)) WHERE key='brand'", [inboundAddress], tx);
      await audit(tx, actor.id, "settings", actor.id, "commercial.updated", { before, after: configured });
    });
  } catch (error) {
    redirect("/admin/configuracoes?" + new URLSearchParams({ aba, erro: fail(error) }).toString());
  }
  redirect("/admin/configuracoes?" + new URLSearchParams({ aba, ok: "Parâmetros atualizados." }).toString());
}

export async function registerInbound(form:FormData) {
  try {
    const actor=await user();
    const ids=z.array(uuid).min(1).max(30).parse(form.getAll("pieces"));
    await dispatchBatch(actor,[...new Set(ids)],text(4,70).parse(form.get("tracking")),text(1,100).parse(form.get("carrier")));
  } catch(error) { result("/envios","erro",fail(error)); }
  result("/envios","ok","Lote de envio registrado.");
}
/** Etiqueta de quem vende: cobra o frete e leva ao pagamento. */
export async function buyLabel(form:FormData) {
  let checkoutUrl:string|null=null;
  try {
    const actor=await user();
    const ids=z.array(uuid).min(1,"Escolha as peças.").max(30).parse(form.getAll("pieces"));
    const {createLabel}=await import("../lib/inbound-labels");
    checkoutUrl=await createLabel(actor,ids,text(1,10).parse(form.get("shipping_service")));
  } catch(error) { result("/envios","erro",fail(error)); }
  if(checkoutUrl) redirect(checkoutUrl);
  result("/envios","ok","Etiqueta reservada. Falta o pagamento.");
}
export async function labelAction(form:FormData) {
  let message="";
  try {
    const actor=await user();
    const id=uuid.parse(form.get("id"));
    const action=z.enum(["cancel","pay_sandbox","issue","dispatch"]).parse(form.get("action"));
    const labels=await import("../lib/inbound-labels");
    const label=await one<{price:number}>("SELECT price FROM inbound_labels WHERE id=$1 AND owner_id=$2",[id,actor.id]);
    if(!label) throw new Error("Etiqueta não encontrada.");
    if(action==="cancel") { await labels.cancelLabel(actor,id); message="Etiqueta cancelada. Escolha outra forma de envio."; }
    if(action==="pay_sandbox") { await labels.confirmLabelPayment(id,"sandbox:"+id,label.price,"sandbox"); message="Pagamento confirmado."; }
    if(action==="issue") { await labels.issueLabel(id); message="Etiqueta atualizada."; }
    if(action==="dispatch") { await labels.dispatchLabel(actor,id); message="Envio registrado. Avisaremos quando as peças chegarem."; }
  } catch(error) { result("/envios","erro",fail(error)); }
  result("/envios","ok",message);
}
export async function buyerReturn(form:FormData) {
  let path=safeRoute(String(form.get("back")??"/conta"));
  let message="Devolução atualizada.";
  try {
    const actor=await user();
    const id=uuid.parse(form.get("id"));
    const action=z.enum(["request","label","posted","code","tracking","inspect","refuse","refund"]).parse(form.get("action"));
    const returns=await import("../lib/returns");
    if(action==="label") { await returns.issueReturnLabel(actor,id); message="Etiqueta pronta. Imprima, cole no pacote e leve ao ponto de postagem."; }
    else if(action==="posted") { await returns.postReturn(actor,id); message="Postagem registrada. Avisaremos quando conferirmos as peças."; }
    else {
      await returns.advanceReturn(actor,id,action,text(0,1000).parse(form.get("value")??""),{
        kind:z.enum(["cancel","regret","defect","credit"]).optional().parse(form.get("kind")??undefined),
        items:z.array(uuid).max(100).parse(form.getAll("items")),
      });
      if(action==="request") { path="/pedidos/"+id; message="Solicitação registrada."; }
    }
  } catch(error) { result(path,"erro",fail(error)); }
  result(path,"ok",message);
}

export async function withdrawalRequest(form: FormData) {
  try {
    const actor = await user();
    const requestKey = uuid.parse(form.get("requestKey"));
    const amount = z.number().int().min(100).max(100000000).parse(parseBrlToCents(form.get("amount")));
    const { requestWithdrawal } = await import("../lib/withdrawals");
    await requestWithdrawal(actor, amount, requestKey);
  } catch (error) { result("/saques", "erro", fail(error)); }
  result("/saques", "ok", "Solicitação de saque registrada.");
}

export async function withdrawalTransition(form: FormData) {
  let path = "/admin/saques";
  try {
    const actor = await user();
    const action = z.enum(["validating", "approved", "processing", "paid", "rejected", "cancelled", "failed"]).parse(form.get("action"));
    if (action === "cancelled") path = "/saques";
    const id = uuid.parse(form.get("id"));
    const { advanceWithdrawal } = await import("../lib/withdrawals");
    await advanceWithdrawal(actor, id, action);
  } catch (error) { result(path, "erro", fail(error)); }
  result(path, "ok", "Status do saque atualizado.");
}

export async function clearanceRequest(form: FormData) {
  try {
    const actor = await user();
    const product = uuid.parse(form.get("product"));
    const amount = z.number().int().min(1).max(100000000).parse(parseBrlToCents(form.get("amount")));
    const { proposeClearance } = await import("../lib/clearances");
    await proposeClearance(actor, product, amount, text(4, 500).parse(form.get("reason")));
  } catch (error) { result("/admin/liquidacoes", "erro", fail(error)); }
  result("/admin/liquidacoes", "ok", "Sugestão de liquidação registrada.");
}

export async function clearanceTransition(form: FormData) {
  let path = "/admin/liquidacoes";
  try {
    const actor = await user();
    const action = z.enum(["consent", "decline", "apply", "cancel"]).parse(form.get("action"));
    if (action === "consent" || action === "decline") path = "/liquidacoes";
    const { advanceClearance } = await import("../lib/clearances");
    await advanceClearance(actor, uuid.parse(form.get("id")), action);
  } catch (error) { result(path, "erro", fail(error)); }
  result(path, "ok", "Liquidação atualizada.");
}

export async function createCashbackAction(form: FormData) {
  try {
    const actor = await user();
    const name = text(2, 120).parse(form.get("name"));
    const minAmountCents = z.number().int().min(100).max(100000000).parse(parseBrlToCents(form.get("minAmount")));
    const cashbackBps = z.number().int().min(1).max(9000).parse(parsePercentToBps(form.get("cashbackPercent")));
    const { createCashbackPromotion } = await import("../lib/cashback");
    await createCashbackPromotion(actor, { name, minAmountCents, cashbackBps });
  } catch (error) {
    result("/admin/cashback", "erro", fail(error));
  }
  result("/admin/cashback", "ok", "Promoção de cashback criada.");
}

export async function toggleCashbackAction(form: FormData) {
  try {
    const actor = await user();
    const id = uuid.parse(form.get("id"));
    const active = form.get("active") === "true";
    const { toggleCashbackPromotion } = await import("../lib/cashback");
    await toggleCashbackPromotion(actor, id, active);
  } catch (error) {
    result("/admin/cashback", "erro", fail(error));
  }
  result("/admin/cashback", "ok", "Promoção atualizada.");
}

export async function assignCashbackAction(form: FormData) {
  const path = safeRoute(String(form.get("back") ?? "/admin/cashback"));
  try {
    const actor = await user();
    const rawPromo = String(form.get("promotionId") ?? "").trim();
    const promotionId = rawPromo ? uuid.parse(rawPromo) : null;
    const productIds = z.array(uuid).min(1).max(100).parse(form.getAll("products"));
    const { assignProductsCashback } = await import("../lib/cashback");
    await assignProductsCashback(actor, promotionId, productIds);
  } catch (error) {
    result(path, "erro", fail(error));
  }
  result(path, "ok", "Cashback atualizado nas peças selecionadas.");
}

export async function brandLogoAction(form: FormData) {
  let message = "";
  try {
    const actor = await user();
    assertPermission(actor, "settings");
    const brand = text(1, 200).parse(form.get("brand"));
    const mode = z.enum(["upload", "suggestion", "remove"]).parse(form.get("mode"));
    const { fetchSuggestedLogo, processBrandLogo, removeBrandLogo, saveBrandLogo } = await import("../lib/brands");
    if (mode === "remove") {
      await removeBrandLogo(brand);
      message = `Logo de ${brand} removido. O monograma será exibido.`;
    } else if (mode === "upload") {
      const file = form.get("logo");
      if (!(file instanceof File) || file.size === 0) throw new Error("Escolha o arquivo do logo.");
      await saveBrandLogo(brand, await processBrandLogo(Buffer.from(await file.arrayBuffer())), "upload", actor.id);
      message = `Logo de ${brand} atualizado.`;
    } else {
      const domain = text(3, 120).parse(form.get("domain")).toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      await saveBrandLogo(brand, await fetchSuggestedLogo(domain), "suggestion", actor.id);
      message = `Sugestão aplicada ao logo de ${brand}.`;
    }
    await audit(await database(), actor.id, "brand_logo", "", mode, { brand });
  } catch (error) {
    result("/admin/marcas", "erro", fail(error));
  }
  result("/admin/marcas", "ok", message);
}

export async function productEditAction(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const back = "/admin/produtos/" + id;
  try {
    const actor = await user();
    const fields = z.object({
      name: text(2), brand: text(), category: text(1, 60), item: text(1, 100), gender: z.enum(genders), age_group: z.enum(ageGroups), size: text(1, 40), color: text(0, 80), material: text(0, 120),
      condition: z.enum(conditions), description: text(4, 2000),
    }).parse(Object.fromEntries(form));
    if (!(await isCatalogPair(fields.category, fields.item))) throw new Error("Escolha um item da categoria selecionada.");
    const price = parseBrlToCents(form.get("price"));
    await updateProduct(actor, id, { ...fields, price, featured: form.get("featured") === "on", free_shipping: form.get("free_shipping") === "on", retail_price: parseBrlToCents(form.get("retail_price")) || null, details: form.has("measure_fits") ? { ...parseMeasures(form), ...(form.get("publish_flaws") === "on" ? { flaws: text(0, 1000).parse(form.get("flaws") ?? "") } : {}) } : undefined });
  } catch (error) {
    result(back, "erro", fail(error));
  }
  result(back, "ok", "Peça atualizada.");
}

export type ProductRowEdit = {
  id: string; name: string; brand: string; category: string; item: string; gender: string; age_group: string; size: string; condition: string;
  price: string; featured: boolean; free_shipping: boolean;
};
export type ProductsSaveResult = { saved: string[]; errors: Record<string, string>; error?: string };

/** Salva de uma vez as linhas alteradas em /admin/produtos. Uma linha com erro não impede as outras de serem salvas. */
export async function productsSaveAction(edits: ProductRowEdit[]): Promise<ProductsSaveResult> {
  const saved: string[] = [];
  const errors: Record<string, string> = {};
  try {
    const actor = await user();
    assertPermission(actor, "catalog");
    const list = z.array(z.looseObject({ id: uuid })).min(1).max(500).parse(edits);
    for (const edit of list) {
      try {
        const fields = z.object({
          name: text(2), brand: text(), category: text(1, 60), item: text(1, 100), gender: z.enum(genders), age_group: z.enum(ageGroups), size: text(1, 40),
          condition: z.enum(conditions), price: text(1, 40), featured: z.boolean(), free_shipping: z.boolean(),
        }).parse(edit);
        if (!(await isCatalogPair(fields.category, fields.item))) throw new Error("Escolha um item da categoria selecionada.");
        // Campos que não aparecem na tabela continuam como estão no banco.
        const current = await one<{ color: string; material: string; description: string }>("SELECT color,material,description FROM products WHERE id=$1", [edit.id]);
        if (!current) throw new Error("Peça não encontrada.");
        await updateProduct(actor, edit.id, { ...current, ...fields, price: parseBrlToCents(fields.price) });
        saved.push(edit.id);
      } catch (error) {
        errors[edit.id] = fail(error);
      }
    }
  } catch (error) {
    return { saved, errors, error: fail(error) };
  }
  return { saved, errors };
}

export async function productDeleteAction(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const requested = String(form.get("back") ?? "");
  const back = requested.startsWith("/admin/produtos") ? requested : "";
  let name = "";
  try {
    if (form.get("confirm") !== "on") throw new Error("Marque a confirmação para excluir a peça.");
    name = await deleteProduct(await user(), id);
  } catch (error) {
    result(back || "/admin/produtos/" + id, "erro", fail(error));
  }
  result(back || "/admin/produtos", "ok", `Peça "${name}" excluída do site.`);
}

export async function catalogAction(form: FormData) {
  let message = "";
  try {
    const actor = await user();
    const op = String(form.get("op") ?? "");
    const category = form.get("category");
    if (op === "add-category") message = `Categoria ${await addCategory(actor, form.get("name"))} criada.`;
    else if (op === "rename-category") message = `Categoria renomeada para ${await renameCategory(actor, category, form.get("name"))}.`;
    else if (op === "remove-category") message = `Categoria ${await removeCategory(actor, category)} excluída.`;
    else if (op === "add-item") message = `Subcategoria ${await addItem(actor, category, form.get("name"))} criada.`;
    else if (op === "rename-item") message = `Subcategoria renomeada para ${await renameItem(actor, category, form.get("item"), form.get("name"))}.`;
    else if (op === "remove-item") message = `Subcategoria ${await removeItem(actor, category, form.get("item"))} excluída.`;
    else throw new Error("Ação inválida.");
  } catch (error) {
    console.error("[dnovo:catalog-action]", error);
    const detail = error instanceof Error && "code" in error ? ` (${String((error as { code?: unknown }).code)}: ${error.message.slice(0, 160)})` : "";
    result("/admin/categorias", "erro", fail(error) + detail);
  }
  result("/admin/categorias", "ok", message);
}

export async function createMemberAction(form: FormData) {
  let message = "";
  try {
    const actor = await user();
    const { createMember, roles } = await import("../lib/team");
    const role = z.enum(roles as [string, ...string[]]).parse(form.get("role")) as (typeof roles)[number];
    const name = text(2, 100).parse(form.get("name"));
    const email = emailSchema.parse(form.get("email"));
    const phone = String(form.get("phone") ?? "").replace(/\D/g, "");
    if (phone.length < 10 || phone.length > 11) throw new Error("Informe um telefone com DDD.");
    const created = await createMember(actor, { role, name, email, phone });
    message = created.sent
      ? `${name} cadastrado(a). Enviamos por e-mail o link para criar a senha.`
      : `${name} cadastrado(a), mas o e-mail não foi enviado. Envie este link para criar a senha (vale 7 dias): ${created.link}`;
  } catch (error) {
    result("/admin/usuarios", "erro", fail(error));
  }
  result("/admin/usuarios", "ok", message);
}

export async function memberRoleAction(form: FormData) {
  try {
    const actor = await user();
    const { changeMemberRole, roles } = await import("../lib/team");
    const role = z.enum(roles as [string, ...string[]]).parse(form.get("role")) as (typeof roles)[number];
    await changeMemberRole(actor, uuid.parse(form.get("id")), role);
  } catch (error) {
    result("/admin/usuarios", "erro", fail(error));
  }
  result("/admin/usuarios", "ok", "Nível atualizado.");
}

export async function commissionPaidAction(form: FormData) {
  try {
    const { markCommissionPaid } = await import("../lib/commissions");
    await markCommissionPaid(await user(), uuid.parse(form.get("id")));
  } catch (error) {
    result("/admin/comissoes", "erro", fail(error));
  }
  result("/admin/comissoes", "ok", "Comissão marcada como paga.");
}

export async function createCouponAction(form: FormData) {
  try {
    const actor = await user();
    const kind = z.enum(["percent", "fixed"]).parse(form.get("kind"));
    const scope = z.enum(["pieces", "shipping", "all"]).parse(form.get("scope") ?? "pieces");
    const value = kind === "percent"
      ? z.number().int().min(1).max(scope === "shipping" ? 10000 : 9000, scope === "shipping" ? "Desconto máximo de 100%." : "Desconto máximo de 90%.").parse(parsePercentToBps(form.get("value")))
      : z.number().int().min(100, "Desconto mínimo de R$ 1,00.").max(100000000).parse(parseBrlToCents(form.get("value")));
    const minAmount = z.number().int().min(0).max(100000000).parse(parseBrlToCents(form.get("minAmount")));
    const usesRaw = String(form.get("maxUses") ?? "").trim();
    const maxUses = usesRaw ? z.coerce.number().int().min(1).max(1000000).parse(usesRaw) : null;
    const dateRaw = String(form.get("expiresAt") ?? "").trim();
    const expiresAt = dateRaw ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(dateRaw) + "T23:59:59-03:00" : null;
    const { createCoupon } = await import("../lib/coupons");
    await createCoupon(actor, { code: String(form.get("code") ?? ""), kind, scope, value, minAmount, maxUses, expiresAt });
  } catch (error) {
    result("/admin/cupons", "erro", fail(error));
  }
  result("/admin/cupons", "ok", "Cupom criado.");
}

export async function couponAction(form: FormData) {
  let message = "Cupom atualizado.";
  try {
    const actor = await user();
    const id = uuid.parse(form.get("id"));
    const { deleteCoupon, setCouponActive } = await import("../lib/coupons");
    const action = form.get("action");
    if (action === "delete") { await deleteCoupon(actor, id); message = "Cupom excluído."; }
    else await setCouponActive(actor, id, action === "activate");
  } catch (error) {
    result("/admin/cupons", "erro", fail(error));
  }
  result("/admin/cupons", "ok", message);
}
