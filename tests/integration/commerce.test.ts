import { afterAll,beforeAll,describe,expect,it,vi } from "vitest";
import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database,one,rows } from "../../lib/db";
import { advance,balances,dispatchBatch,transfer } from "../../lib/workflow";
import { reserve,confirmPayment,canViewSoldProduct,addToCart,cartHold,renewCartHolds } from "../../lib/shop";
import { advanceReturn } from "../../lib/returns";
import { advanceClearance, proposeClearance } from "../../lib/clearances";
import { assignProductsCashback, createCashbackPromotion } from "../../lib/cashback";
import { markCommissionPaid, pendingCommissions } from "../../lib/commissions";
import { createMember } from "../../lib/team";
import { completePasswordReset, createPasswordReset, verifyPassword, type User } from "../../lib/auth";

let folder:string;
let client:User;
let admin:User;
let buyerA:User;
let buyerB:User;
let piece:string;
let product:string;
let order:string;
let winner:User;
const address={recipient:"Teste",postal:"20020050"};
const FRETE=2500;
async function actor(email:string,role:User["role"]) {
 return one<User>("INSERT INTO users(email,name,password,role) VALUES($1,'Teste','hash',$2) RETURNING id,email,name,role",[email,role]);
}
beforeAll(async()=>{
 folder=await mkdtemp(join(tmpdir(),"dnovo-vitest-"));
 process.env.DNOVO_DATA_DIR=folder;
 process.env.DNOVO_PAYMENT_SANDBOX="1";
 process.env.DNOVO_DEMO="0";
 process.env.SUPERFRETE_TOKEN="teste";
 process.env.SUPERFRETE_CEP_ORIGEM="01001000";
 vi.stubGlobal("fetch",async()=>Response.json([{id:2,name:"SEDEX",price:40,delivery_time:1,company:{name:"Correios"},has_error:false},{id:1,name:"PAC",price:FRETE/100,delivery_time:5,company:{name:"Correios"},has_error:false}]));
 client=await actor("client@example.test","cliente");
 admin=await actor("admin@example.test","admin");
 buyerA=await actor("a@example.test","cliente");
 buyerB=await actor("b@example.test","cliente");
 piece=(await one<{id:string}>(`INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description)
   VALUES($1,'Casaco','Marca','Roupas','M','Marrom','Lã','Excelente','Casaco teste') RETURNING id`,[client.id])).id;
 await rows("INSERT INTO photos(submission_id,mime,data,position) VALUES($1,'image/png',decode('00','hex'),0)",[piece]);
});
afterAll(async()=>{if(folder){await (await database()).close();await rm(folder,{recursive:true,force:true});}});
describe("fluxo persistido",()=>{
 it("bloqueia publicação sem aprovação e alteração por operador sem permissão",async()=>{
  await expect(advance(admin,piece,"publish",{})).rejects.toThrow();
  await expect(advance(client,piece,"propose",{resale:"10000",floor:"7500",direct:"3500"})).rejects.toThrow("permissão");
 });
 it("registra proposta, aceite, recebimento, inspeção e publicação",async()=>{
  await advance(admin,piece,"propose",{resale:"10000",floor:"7500",direct:"3500"});
  const proposal=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1",[piece]);
  await expect(advance(buyerA,piece,"respond",{proposal:proposal.id,option:"consign_cash",terms:"on"})).rejects.toThrow();
  await advance(client,piece,"respond",{proposal:proposal.id,option:"consign_cash",terms:"on"});
  await advance(client,piece,"dispatch",{tracking:"TESTE-"+piece.slice(0,8)});
  await advance(admin,piece,"receive",{});
  await advance(admin,piece,"inspect",{result:"approved",note:"Conferido"});
  await advance(admin,piece,"publish",{});
  const row=await one<{id:string;sku:string}>("SELECT id,sku FROM products WHERE submission_id=$1",[piece]);
  expect(row.sku).toMatch(/^DNRXXXM\d{2}01$/);
  product=row.id;
 });
 it("segura a peça no carrinho por 10 minutos e libera para outra cliente depois",async()=>{
  await addToCart(buyerA,product);
  expect((await cartHold(product))?.user_id).toBe(buyerA.id);
  await expect(addToCart(buyerB,product)).rejects.toThrow("carrinho de outra cliente");
  await expect(reserve(buyerB,address,false,"1")).rejects.toThrow("vazio");
  await rows("UPDATE cart SET added_at=now()-interval '11 minutes' WHERE product_id=$1",[product]);
  expect(await cartHold(product)).toBeUndefined();
  await renewCartHolds(buyerA.id);
  expect((await cartHold(product))?.user_id).toBe(buyerA.id);
  await rows("UPDATE cart SET added_at=now()-interval '11 minutes' WHERE product_id=$1",[product]);
  await addToCart(buyerB,product);
  await renewCartHolds(buyerA.id);
  expect((await cartHold(product))?.user_id).toBe(buyerB.id);
  expect(await rows("SELECT user_id FROM cart WHERE product_id=$1",[product])).toEqual([{user_id:buyerB.id}]);
  await rows("DELETE FROM cart WHERE product_id=$1",[product]);
 });
 it("concede uma única reserva concorrente",async()=>{
  // Reservas de carrinho já vencidas: as duas clientes chegam juntas ao checkout.
  await rows("INSERT INTO cart(user_id,product_id,added_at) VALUES($1,$3,'1970-01-01'),($2,$3,'1970-01-01')",[buyerA.id,buyerB.id,product]);
  await (await database()).transaction(tx=>transfer(tx,"test-credit",buyerA.id,"company","promo",4000,"integration"));
  const contest=await Promise.allSettled([reserve(buyerA,address,true,"1"),reserve(buyerB,address,false,"1")]);
  expect(contest.filter(x=>x.status==="fulfilled")).toHaveLength(1);
  const result=contest.find(x=>x.status==="fulfilled");
  if(!result) throw new Error("Reserva ausente");
  order=result.value;
  winner=contest[0].status==="fulfilled"?buyerA:buyerB;
  expect(await rows("SELECT * FROM reservations WHERE active AND product_id=$1",[product])).toHaveLength(1);
  if(winner.id===buyerA.id) expect((await balances(buyerA.id)).promo).toBe(1000);
 });
 it("processa confirmação duplicada sem criar repasse adicional",async()=>{
  const record=await one<{external_amount:number}>("SELECT external_amount FROM orders WHERE id=$1",[order]);
  await Promise.all([confirmPayment(order,"event-1",record.external_amount,winner.id),confirmPayment(order,"event-1",record.external_amount,winner.id)]);
  expect(await rows("SELECT * FROM payment_events WHERE order_id=$1",[order])).toHaveLength(1);
  expect(await rows("SELECT amount,status FROM payouts WHERE order_id=$1",[order])).toEqual([{amount:6000,status:"pending"}]);
  expect((await balances(client.id)).pending).toBe(6000);
  await expect(rows("UPDATE ledger SET amount=1 WHERE user_id=$1",[client.id])).rejects.toThrow("imutável");
 });
 it("gera notificações de comissão na negociação e na venda e permite marcar como paga",async()=>{
  const notices=await rows<{id:string;kind:string;commission:number;base_amount:number;payee_id:string;status:string}>("SELECT id,kind,commission,base_amount,payee_id,status FROM commission_notices ORDER BY kind");
  expect(notices.map(n=>[n.kind,n.base_amount,n.commission,n.payee_id,n.status])).toEqual([["negotiation",10000,4000,admin.id,"pending"],["sale",10000,4000,admin.id,"pending"]]);
  expect(await pendingCommissions()).toEqual({count:2,total:8000});
  await expect(markCommissionPaid(client,notices[1].id)).rejects.toThrow("permissão");
  await markCommissionPaid(admin,notices[1].id);
  await expect(markCommissionPaid(admin,notices[1].id)).rejects.toThrow("já paga");
  expect((await pendingCommissions()).count).toBe(1);
 });
 it("admin cadastra usuários da equipe com nível, nome, e-mail e telefone",async()=>{
  const created=await createMember(admin,{role:"atendimento",name:"Equipe Nova",email:"equipe@example.test",phone:"11999998888"});
  expect(await one("SELECT role,name,profile->>'phone' phone FROM users WHERE id=$1",[created.id])).toEqual({role:"atendimento",name:"Equipe Nova",phone:"11999998888"});
  const token=new URL(created.link).searchParams.get("token")!;
  await completePasswordReset(token,"SenhaNovaEquipe2026!");
  await expect(createMember(admin,{role:"superadmin",name:"X",email:"x@example.test",phone:"11999998888"})).rejects.toThrow("nível");
  await expect(createMember(client,{role:"cliente",name:"X",email:"y@example.test",phone:"11999998888"})).rejects.toThrow("permissão");
  await expect(createMember(admin,{role:"cliente",name:"X",email:"equipe@example.test",phone:"11999998888"})).rejects.toThrow("Já existe");
 });
 it("retira a peça paga do carrinho das outras clientes e da vitrine",async()=>{
  const loser=winner.id===buyerA.id?buyerB:buyerA;
  expect(await one<{status:string}>("SELECT status FROM products WHERE id=$1",[product])).toEqual({status:"sold"});
  expect(await rows("SELECT * FROM cart WHERE product_id=$1",[product])).toHaveLength(0);
  await expect(reserve(loser,address,false,"1")).rejects.toThrow("vazio");
  expect(await canViewSoldProduct(null,{id:product})).toBe(false);
  expect(await canViewSoldProduct(loser,{id:product})).toBe(false);
  expect(await canViewSoldProduct(winner,{id:product})).toBe(true);
  expect(await canViewSoldProduct(client,{id:product,owner_id:client.id})).toBe(true);
  expect(await canViewSoldProduct(admin,{id:product})).toBe(true);
 });
 it("reembolsa uma vez, cancela o repasse e restaura cada origem de crédito",async()=>{
  await advanceReturn(winner,order,"request","Cancelamento de compra antes da expedição");
  await advanceReturn(admin,order,"inspect","Pedido permaneceu no estoque");
  await Promise.all([advanceReturn(admin,order,"refund",""),advanceReturn(admin,order,"refund","")]);
  expect(await rows("SELECT provider FROM refunds WHERE order_id=$1",[order])).toEqual([{provider:"sandbox"}]);
  expect((await balances(client.id)).pending).toBe(0);
  if(winner.id===buyerA.id) expect((await balances(winner.id)).promo).toBe(4000);
 });

});

describe("aceites e regras preservadas",()=>{
 async function newPiece() {
  return (await one<{id:string}>(`INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description)
   VALUES($1,'Bolsa','Marca','Bolsas','M','Marrom','Couro','Excelente','Bolsa teste') RETURNING id`,[client.id])).id;
 }
 async function receive(id:string,option:string) {
  await advance(admin,id,"propose",{resale:"10000",floor:"7500",direct:"3500"});
  const version=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1",[id]);
  await advance(client,id,"respond",{proposal:version.id,option,terms:"on"});
  await advance(client,id,"dispatch",{tracking:"TESTE-"+id.slice(0,8)});
  await advance(admin,id,"receive",{});
 }
 it("bloqueia aceite expirado",async()=>{
  const id=await newPiece();
  await rows("UPDATE submissions SET status='PROPOSAL_SENT' WHERE id=$1",[id]);
  const old=await one<{id:string}>(`INSERT INTO proposals(submission_id,version,author_id,resale,floor,direct,commission_bps,bonus_bps,curve,terms_version,note,expires_at)
    VALUES($1,1,$2,10000,7500,3500,4000,2000,'[0,500,1000,1500,2000,2500]','sandbox-v1','',now()-interval '1 day') RETURNING id`,[id,admin.id]);
  await expect(advance(client,id,"respond",{proposal:old.id,option:"direct_cash",terms:"on"})).rejects.toThrow("expirada");
 });
 it("credita compra direta em dinheiro após inspeção",async()=>{
  const id=await newPiece();
  await receive(id,"direct_cash");
  expect((await balances(client.id)).financial??0).toBe(0);
  await advance(admin,id,"inspect",{result:"approved",note:"Conferida"});
  expect((await balances(client.id)).financial).toBe(3500);
 });
 it("exige novo aceite e separa principal de bônus",async()=>{
  const id=await newPiece();
  await receive(id,"direct_credit");
  await advance(admin,id,"inspect",{result:"divergence",note:"Conservação divergente"});
  await expect(advance(admin,id,"publish",{})).rejects.toThrow();
  await advance(admin,id,"propose",{resale:"9500",floor:"7000",direct:"3101"});
  const revision=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1 AND version=2",[id]);
  await advance(client,id,"respond",{proposal:revision.id,option:"direct_credit",terms:"on"});
  expect((await balances(client.id)).principal).toBe(3101);
  expect((await balances(client.id)).promo).toBe(620);
 });
 it("agrupa modalidades diferentes no mesmo lote sem permitir peças de outro cliente",async()=>{
  const ids=[await newPiece(),await newPiece()];
  for(const [index,id] of ids.entries()) {
    await advance(admin,id,"propose",{resale:"9500",floor:"7000",direct:"3000"});
    const proposal=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1",[id]);
    await advance(client,id,"respond",{proposal:proposal.id,option:index?"consign_cash":"direct_credit",terms:"on"});
  }
  await expect(dispatchBatch(buyerA,ids,"LOTE-0123","Correios")).rejects.toThrow("peças próprias");
  const batch=await dispatchBatch(client,ids,"LOTE-0123","Correios");
  expect(await rows("SELECT status FROM submissions WHERE inbound_id=$1",[batch])).toEqual([{status:"IN_TRANSIT"},{status:"IN_TRANSIT"}]);
 });
 it("encaminha devolução quando a revisão é recusada",async()=>{
  const id=await newPiece();
  await receive(id,"consign_cash");
  await advance(admin,id,"inspect",{result:"divergence",note:"Conservação divergente"});
  await advance(admin,id,"propose",{resale:"9500",floor:"7000",direct:"3000"});
  const revision=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1 AND version=2",[id]);
  await advance(client,id,"respond",{proposal:revision.id,option:"declined"});
  expect(await one("SELECT status FROM submissions WHERE id=$1",[id])).toEqual({status:"RETURN_PENDING"});
  expect(await rows("SELECT id FROM agreements WHERE submission_id=$1",[id])).toEqual([]);
 });
 it("rejeita na inspeção, anexa foto da inspeção e encaminha devolução",async()=>{
  const id=await newPiece();
  await rows("INSERT INTO photos(submission_id,mime,data,position) VALUES($1,'image/webp',decode('00','hex'),0)",[id]);
  await receive(id,"consign_cash");
  await advance(admin,id,"inspect",{result:"rejected",note:"Peça com avaria irreparável"},[{mime:"image/webp",data:Buffer.from([1,2,3])}]);
  expect(await one("SELECT status FROM submissions WHERE id=$1",[id])).toEqual({status:"RETURN_PENDING"});
  expect(await rows("SELECT stage FROM photos WHERE submission_id=$1 ORDER BY position",[id])).toEqual([{stage:"submission"},{stage:"inspection"}]);
  await expect(advance(admin,id,"publish",{})).rejects.toThrow();
  await advance(admin,id,"return",{});
  expect(await one("SELECT status FROM submissions WHERE id=$1",[id])).toEqual({status:"RETURNED"});
 });
 it("registra novo valor sugerido e foto na revisão de proposta e preserva foto original na capa",async()=>{
  const id=await newPiece();
  const originalPhoto=await one<{id:string}>("INSERT INTO photos(submission_id,mime,data,position) VALUES($1,'image/webp',decode('00','hex'),0) RETURNING id",[id]);
  await receive(id,"consign_cash");
  await expect(advance(admin,id,"inspect",{result:"divergence",note:"Valor inválido",suggested_resale:"0"})).rejects.toThrow("novo valor sugerido");
  await advance(admin,id,"inspect",{result:"divergence",note:"Desgaste na alça",suggested_resale:"8500"},[{mime:"image/webp",data:Buffer.from([4,5,6])}]);
  expect(await one("SELECT status FROM submissions WHERE id=$1",[id])).toEqual({status:"REVISION_REQUIRED"});
  expect(await one("SELECT suggested_resale FROM inspections WHERE submission_id=$1 ORDER BY created_at DESC LIMIT 1",[id])).toEqual({suggested_resale:8500});
  expect(await rows("SELECT stage FROM photos WHERE submission_id=$1 ORDER BY position",[id])).toEqual([{stage:"submission"},{stage:"inspection"}]);
  await advance(admin,id,"propose",{resale:"8500",floor:"7000",direct:"3000"});
  const revision=await one<{id:string}>("SELECT id FROM proposals WHERE submission_id=$1 AND version=2",[id]);
  await advance(client,id,"respond",{proposal:revision.id,option:"consign_cash",terms:"on"});
  await advance(admin,id,"publish",{});
  expect(await one("SELECT image FROM products WHERE submission_id=$1",[id])).toEqual({image:"/api/fotos/"+originalPhoto.id});
 });
});

describe("liquidações especiais", () => {
 async function clearanceProduct(mode: string) {
  return (await one<{ id: string }>(`INSERT INTO products
    (slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,curve,status,demo)
    VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Casaco','Marca','Roupas','M','Marrom','Lã','Excelente','Teste',10000,10000,7500,4000,$2,'[0,500,1000,1500,2000,2500]','available',true)
    RETURNING id`, [client.id, mode])).id;
 }
 it("preserva preço e exige autorização específica antes da aprovação comercial", async () => {
  const id = await clearanceProduct("consigned");
  const request = await proposeClearance(admin, id, 6900, "Baixa rotatividade");
  expect(request.status).toBe("waiting_owner");
  await expect(advanceClearance(admin, request.id, "apply")).rejects.toThrow("autorização");
  await expect(advanceClearance(buyerA, request.id, "consent")).rejects.toThrow("indisponível");
  await advanceClearance(client, request.id, "consent");
  expect(await one("SELECT price FROM products WHERE id=$1", [id])).toEqual({ price: 10000 });
  await expect(advanceClearance(client, request.id, "apply")).rejects.toThrow("permissão");
  await Promise.all([advanceClearance(admin, request.id, "apply"), advanceClearance(admin, request.id, "apply")]);
  expect(await one("SELECT price,floor,commission_bps FROM products WHERE id=$1", [id])).toEqual({ price: 6900, floor: 6900, commission_bps: 4000 });
  expect(await rows("SELECT id FROM price_history WHERE product_id=$1", [id])).toHaveLength(1);
 });
 it("preserva o piso próprio e exige nova proposta quando o preço muda", async () => {
  const id = await clearanceProduct("own");
  await expect(proposeClearance(admin, id, 7000, "Baixa rotatividade")).rejects.toThrow("limite de estoque próprio");
  const request = await proposeClearance(admin, id, 8000, "Baixa rotatividade");
  await rows("UPDATE products SET price=9500 WHERE id=$1", [id]);
  await expect(advanceClearance(admin, request.id, "apply")).rejects.toThrow("mudou");
  expect(await one("SELECT price FROM products WHERE id=$1", [id])).toEqual({ price: 9500 });
 });
});

describe("pagamentos Mercado Pago", () => {
 it("confirma pedido de forma idempotente e protege contra pagamento tardio de pedido cancelado", async () => {
  process.env.MERCADOPAGO_ACCESS_TOKEN = "TEST-token-integration";
  try {
   const mpBuyer = await actor("mp-buyer@example.test", "cliente");
   const prodId = (await one<{ id: string }>(`INSERT INTO products
    (slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,curve,status,demo)
    VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Bolsa MP','Marca','Bolsas','U','Preta','Couro','Excelente','Teste',10000,10000,7500,4000,'own','[0,500,1000,1500,2000,2500]','available',true)
    RETURNING id`, [client.id])).id;
   await rows("INSERT INTO cart VALUES($1,$2)", [mpBuyer.id, prodId]);
   const mpOrderId = await reserve(mpBuyer,address,false,"1");
   const mpOrder = await one<{ external_amount: number }>("SELECT external_amount FROM orders WHERE id=$1", [mpOrderId]);

   await Promise.all([
    confirmPayment(mpOrderId, "mp:112233", mpOrder.external_amount, undefined, { provider: "mercadopago", providerPaymentId: "112233" }),
    confirmPayment(mpOrderId, "mp:112233", mpOrder.external_amount, undefined, { provider: "mercadopago", providerPaymentId: "112233" }),
   ]);

   expect(await one("SELECT status,payment_provider,provider_payment_id FROM orders WHERE id=$1", [mpOrderId])).toEqual({
    status: "paid",
    payment_provider: "mercadopago",
    provider_payment_id: "112233",
   });
   expect(await rows("SELECT * FROM payment_events WHERE order_id=$1", [mpOrderId])).toHaveLength(1);

   const lateProdId = (await one<{ id: string }>(`INSERT INTO products
    (slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,curve,status,demo)
    VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Sapato MP','Marca','Calçados','37','Marrom','Couro','Excelente','Teste',10000,10000,7500,4000,'own','[0,500,1000,1500,2000,2500]','available',true)
    RETURNING id`, [client.id])).id;
   await rows("INSERT INTO cart VALUES($1,$2)", [mpBuyer.id, lateProdId]);
   const lateOrderId = await reserve(mpBuyer,address,false,"1");
   const lateOrder = await one<{ external_amount: number }>("SELECT external_amount FROM orders WHERE id=$1", [lateOrderId]);
   await rows("UPDATE orders SET status='cancelled' WHERE id=$1", [lateOrderId]);
   await rows("UPDATE reservations SET active=false WHERE order_id=$1", [lateOrderId]);
   await rows("UPDATE products SET status='available' WHERE id=$1", [lateProdId]);

   await confirmPayment(lateOrderId, "mp:998877", lateOrder.external_amount, undefined, { provider: "mercadopago", providerPaymentId: "998877" });
   expect(await one("SELECT status FROM orders WHERE id=$1", [lateOrderId])).toEqual({ status: "cancelled" });
   expect(await one("SELECT status FROM products WHERE id=$1", [lateProdId])).toEqual({ status: "available" });
   expect(await rows("SELECT action FROM audit WHERE entity_id=$1 AND action='payment.late_requires_refund'", [lateOrderId])).toHaveLength(1);
  } finally {
   delete process.env.MERCADOPAGO_ACCESS_TOKEN;
  }
 });
});

describe("deduplicação de proposta e recuperação de senha", () => {
 it("impede propostas simultâneas idênticas de duplicarem registros na linha do tempo", async () => {
  const id = (await one<{ id: string }>(`INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description)
    VALUES($1,'Saia','Marca','Roupas','P','Preta','Seda','Excelente','Saia teste') RETURNING id`, [client.id])).id;
  await Promise.all([
   advance(admin, id, "propose", { resale: "10000", floor: "7500", direct: "3500", note: "Avaliação padrão" }),
   advance(admin, id, "propose", { resale: "10000", floor: "7500", direct: "3500", note: "Avaliação padrão" }),
   advance(admin, id, "propose", { resale: "10000", floor: "7500", direct: "3500", note: "Avaliação padrão" }),
  ]);
  expect(await rows("SELECT version FROM proposals WHERE submission_id=$1", [id])).toHaveLength(1);
  expect(await rows("SELECT action FROM audit WHERE entity_id=$1 AND action='propose'", [id])).toHaveLength(1);
 });
 it("aplica 70% de preço mínimo e 25% de compra direta quando omitidos e preserva edições manuais", async () => {
  const id = (await one<{ id: string }>(`INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description)
    VALUES($1,'Bolsa Clássica','Marca','Bolsas','M','Caramelo','Couro','Excelente','Bolsa teste') RETURNING id`, [client.id])).id;
  await advance(admin, id, "propose", { resale: "100000", floor: "", direct: "" });
  const initial = await one<{ resale: number; floor: number; direct: number }>(
    "SELECT resale, floor, direct FROM proposals WHERE submission_id=$1 ORDER BY version DESC LIMIT 1",
    [id],
  );
  expect(initial).toEqual({ resale: 100000, floor: 70000, direct: 25000 });
  await advance(admin, id, "propose", { resale: "100000", floor: "78000", direct: "30000" });
  const edited = await one<{ resale: number; floor: number; direct: number }>(
    "SELECT resale, floor, direct FROM proposals WHERE submission_id=$1 ORDER BY version DESC LIMIT 1",
    [id],
  );
  expect(edited).toEqual({ resale: 100000, floor: 78000, direct: 30000 });
 });
 it("gera token de recuperação, redefine a senha e invalida reutilização", async () => {
  const { token } = await createPasswordReset("client@example.test");
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  await completePasswordReset(token!, "NovaSenhaSegura2026!");
  const updated = await one<{ password: string }>("SELECT password FROM users WHERE id=$1", [client.id]);
  expect(await verifyPassword("NovaSenhaSegura2026!", updated.password)).toBe(true);
  await expect(completePasswordReset(token!, "OutraSenhaSegura2026!")).rejects.toThrow("inválido ou expirado");
  await expect(completePasswordReset("0".repeat(64), "OutraSenhaSegura2026!")).rejects.toThrow("inválido ou expirado");
 });
});

describe("DNovoCoin, parâmetros de cálculo e promoções de cashback", () => {
 it("aplica percentuais configuráveis de piso e compra direta ao propor valores", async () => {
  const before = await one<{ value: Record<string, unknown> }>("SELECT value FROM settings WHERE key='commercial'");
  try {
   await rows("UPDATE settings SET value = $1 WHERE key='commercial'", [
    JSON.stringify({ ...before.value, floorBps: 6500, directBps: 3000 }),
   ]);
   const sub = await one<{ id: string }>(
    `INSERT INTO submissions(owner_id,name,brand,category,size,color,material,condition,description)
     VALUES($1,'Jaqueta Config','Marca','Roupas','M','Preta','Couro','Excelente','Jaqueta teste') RETURNING id`,
    [client.id],
   );
   await advance(admin, sub.id, "propose", { resale: "100000", floor: "", direct: "" });
   const prop = await one<{ floor: number; direct: number }>(
    "SELECT floor, direct FROM proposals WHERE submission_id=$1 ORDER BY version DESC LIMIT 1",
    [sub.id],
   );
   expect(prop).toEqual({ floor: 65000, direct: 30000 });
  } finally {
   await rows("UPDATE settings SET value = $1 WHERE key='commercial'", [JSON.stringify(before.value)]);
  }
 });

 it("concede cashback em DNovoCoin quando atinge o mínimo, ignora abaixo do mínimo e estorna no reembolso", async () => {
  const promo = await createCashbackPromotion(admin, {
   name: "Campanha 15%",
   minAmountCents: 10000,
   cashbackBps: 1500,
  });
  const eligibleProd = (
   await one<{ id: string }>(
    `INSERT INTO products(slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,curve,status,demo)
     VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Vestido Cashback','Marca','Roupas','P','Verde','Seda','Excelente','Teste',12000,12000,8000,4000,'own','[0,500,1000,1500,2000,3000]','available',true)
     RETURNING id`,
    [client.id],
   )
  ).id;
  const smallProd = (
   await one<{ id: string }>(
    `INSERT INTO products(slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,curve,status,demo)
     VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Lenço Cashback','Marca','Acessórios','U','Bege','Seda','Excelente','Teste',8000,8000,5000,2000,'own','[0,500,1000,1500,2000,3000]','available',true)
     RETURNING id`,
    [client.id],
   )
  ).id;
  await assignProductsCashback(admin, promo.id, [eligibleProd, smallProd]);

  const cbBuyer = await actor("cashback-buyer@example.test", "cliente");
  await rows("INSERT INTO cart VALUES($1,$2)", [cbBuyer.id, smallProd]);
  const smallOrderId = await reserve(cbBuyer,address,false,"1");
  const smallOrder = await one<{ external_amount: number; cashback_amount: number }>(
   "SELECT external_amount, cashback_amount FROM orders WHERE id=$1",
   [smallOrderId],
  );
  expect(smallOrder.cashback_amount).toBe(0);
  await confirmPayment(smallOrderId, "cb-small-" + smallOrderId, smallOrder.external_amount, cbBuyer.id);
  expect((await balances(cbBuyer.id)).promo ?? 0).toBe(0);

  await rows("INSERT INTO cart VALUES($1,$2)", [cbBuyer.id, eligibleProd]);
  const eligibleOrderId = await reserve(cbBuyer,address,false,"1");
  const eligibleOrder = await one<{ external_amount: number; cashback_amount: number }>(
   "SELECT external_amount, cashback_amount FROM orders WHERE id=$1",
   [eligibleOrderId],
  );
  expect(eligibleOrder.cashback_amount).toBe(1800);
  await confirmPayment(eligibleOrderId, "cb-ok-" + eligibleOrderId, eligibleOrder.external_amount, cbBuyer.id);
  expect((await balances(cbBuyer.id)).promo).toBe(1800);

  await advanceReturn(cbBuyer, eligibleOrderId, "request", "Devolução para estorno de cashback");
  await advanceReturn(admin, eligibleOrderId, "inspect", "Conferido em estoque");
  await advanceReturn(admin, eligibleOrderId, "refund", "");
  expect((await balances(cbBuyer.id)).promo).toBe(0);
 });

 it("aplica desconto em DNovoCoin quando coberto integralmente e preserva repasse consignado", async () => {
  const coinBuyer = await actor("coin-buyer@example.test", "cliente");
  const consignedProd = (
   await one<{ id: string }>(
    `INSERT INTO products(slug,sku,owner_id,name,brand,category,size,color,material,condition,description,initial_price,price,floor,cost,mode,commission_bps,curve,status,demo)
     VALUES(gen_random_uuid()::text,gen_random_uuid()::text,$1,'Bolsa DNovoCoin','Marca','Bolsas','M','Marrom','Couro','Excelente','Teste',20000,20000,14000,0,'consigned',4000,'[0,500,1000,1500,2000,2500]','available',true)
     RETURNING id`,
    [client.id],
   )
  ).id;
  await (await database()).transaction((tx) =>
   transfer(tx, "seed-coin-" + coinBuyer.id, coinBuyer.id, "company", "principal", 18000, "integration"),
  );
  await rows("INSERT INTO cart VALUES($1,$2)", [coinBuyer.id, consignedProd]);
  const coinOrderId = await reserve(coinBuyer,address,true,"1");
  const coinOrder = await one<{ subtotal: number; external_amount: number }>(
   "SELECT subtotal, external_amount FROM orders WHERE id=$1",
   [coinOrderId],
  );
  expect(coinOrder).toEqual({ subtotal: 18000, external_amount: FRETE });
  expect((await balances(coinBuyer.id)).principal).toBe(0);

  await confirmPayment(coinOrderId, "coin-pay-" + coinOrderId, FRETE, coinBuyer.id);
  const payout = await one<{ amount: number }>("SELECT amount FROM payouts WHERE order_id=$1", [coinOrderId]);
  expect(payout.amount).toBe(12000);
 });
 it("cobra o frete cotado e zera o frete quando todas as peças têm promoção de frete grátis", async () => {
  const shipBuyer = await actor("frete@example.test", "cliente");
  const [paidProd, freeProd] = (await rows<{ id: string }>("SELECT id FROM products WHERE status='available' AND owner_id IS DISTINCT FROM $1 ORDER BY id LIMIT 2", [shipBuyer.id]));
  if (!paidProd || !freeProd) throw new Error("SEM PECAS");
  await rows("UPDATE products SET free_shipping=true WHERE id=$1", [freeProd.id]);
  await rows("INSERT INTO cart VALUES($1,$2)", [shipBuyer.id, freeProd.id]);
  const freeOrder = await one<{ shipping: number }>("SELECT shipping FROM orders WHERE id=$1", [await reserve(shipBuyer, address, false)]);
  expect(freeOrder.shipping).toBe(0);
  await rows("INSERT INTO cart VALUES($1,$2)", [shipBuyer.id, paidProd.id]);
  const paidOrder = await one<{ shipping: number }>("SELECT shipping FROM orders WHERE id=$1", [await reserve(shipBuyer, address, false, "1")]);
  expect(paidOrder.shipping).toBe(FRETE);
 });
 it("sem cupom de frete grátis, cobra a transportadora que a cliente escolheu", async () => {
  const buyer = await actor("escolhe-frete@example.test", "cliente");
  await rows("UPDATE orders SET expires_at=now()-interval '1 minute' WHERE status='pending'");
  await reserve(buyer, address, false, "2").catch(() => null);
  const prod = await one<{ id: string }>("SELECT id FROM products WHERE status='available' AND NOT free_shipping AND owner_id IS DISTINCT FROM $1 ORDER BY id LIMIT 1", [buyer.id]);
  if (!prod) throw new Error("SEM PECAS");
  await rows("INSERT INTO cart VALUES($1,$2)", [buyer.id, prod.id]);
  await expect(reserve(buyer, address, false)).rejects.toThrow("Escolha uma forma de envio");
  const order = await one<{ shipping: number }>("SELECT shipping FROM orders WHERE id=$1", [await reserve(buyer, address, false, "2")]);
  expect(order.shipping).toBe(4000);
 });
 it("aplica cupom de desconto no checkout, uma vez por cliente e respeitando o limite", async () => {
  const { createCoupon } = await import("../../lib/coupons");
  const admin = await actor("cupom-admin@example.test", "admin");
  const buyer = await actor("cupom@example.test", "cliente");
  await createCoupon(admin, { code: "teste10", kind: "percent", value: 1000, minAmount: 0, maxUses: 2, expiresAt: null });
  const [prod, prod2] = await rows<{ id: string; price: number }>("SELECT id,price FROM products WHERE status='available' AND owner_id IS DISTINCT FROM $1 AND free_shipping ORDER BY id LIMIT 2", [buyer.id]).then(async r => r.length >= 2 ? r : rows<{ id: string; price: number }>("UPDATE products SET free_shipping=true WHERE id IN (SELECT id FROM products WHERE status='available' AND owner_id IS DISTINCT FROM $1 ORDER BY id LIMIT 2) RETURNING id,price", [buyer.id]));
  if (!prod || !prod2) throw new Error("SEM PECAS");
  await rows("INSERT INTO cart VALUES($1,$2)", [buyer.id, prod.id]);
  await expect(reserve(buyer, address, false, undefined, "NAOEXISTE")).rejects.toThrow("Cupom inválido");
  const orderId = await reserve(buyer, address, false, undefined, " teste10 ");
  const order = await one<{ subtotal: number; discount: number; external_amount: number; coupon_code: string }>("SELECT subtotal,discount,external_amount,coupon_code FROM orders WHERE id=$1", [orderId]);
  expect(order).toEqual({ subtotal: prod.price, discount: Math.floor(prod.price / 10), external_amount: prod.price - Math.floor(prod.price / 10), coupon_code: "TESTE10" });
  await rows("INSERT INTO cart VALUES($1,$2)", [buyer.id, prod2.id]);
  await expect(reserve(buyer, address, false, undefined, "TESTE10")).rejects.toThrow("já usou");
 });
 it("cupom de frete abate o frete cotado", async () => {
  const { createCoupon } = await import("../../lib/coupons");
  const admin = await actor("cupom-frete-admin@example.test", "admin");
  const buyer = await actor("cupom-frete@example.test", "cliente");
  await createCoupon(admin, { code: "FRETE50", kind: "percent", scope: "shipping", value: 5000, minAmount: 0, maxUses: null, expiresAt: null });
  // Libera peças de reservas anteriores do teste (o checkout expira reservas vencidas).
  await rows("UPDATE orders SET expires_at=now()-interval '1 minute' WHERE status='pending'");
  await rows("UPDATE products SET free_shipping=false");
  await reserve(buyer, address, false, "1").catch(() => null);
  const prod = await one<{ id: string; price: number }>("SELECT id,price FROM products WHERE status='available' AND NOT free_shipping AND owner_id IS DISTINCT FROM $1 ORDER BY id LIMIT 1", [buyer.id]);
  if (!prod) throw new Error("SEM PECAS");
  await rows("INSERT INTO cart VALUES($1,$2)", [buyer.id, prod.id]);
  const order = await one<{ shipping: number; discount: number; shipping_discount: number; external_amount: number }>("SELECT shipping,discount,shipping_discount,external_amount FROM orders WHERE id=$1", [await reserve(buyer, address, false, "1", "frete50")]);
  expect(order).toEqual({ shipping: FRETE, discount: 0, shipping_discount: Math.floor(FRETE / 2), external_amount: prod.price + FRETE - Math.floor(FRETE / 2) });
 });
 it("cupom de boas-vindas zera o frete só na conta da pessoa, uma vez e por sete dias", async () => {
  const { createWelcomeCoupon, welcomeCouponExpiry } = await import("../../lib/coupons");
  expect(welcomeCouponExpiry(new Date("2026-12-25T01:30:00Z"))).toBe("2026-12-31T23:59:59-03:00");
  const buyer = await actor("boas-vindas@example.test", "cliente");
  const other = await actor("boas-vindas-outra@example.test", "cliente");
  const { code } = await createWelcomeCoupon(buyer.id);
  expect(code).toMatch(/^FRETE-[A-Z2-9]{8}$/);
  expect((await createWelcomeCoupon(other.id)).code).not.toBe(code);
  await rows("UPDATE orders SET expires_at=now()-interval '1 minute' WHERE status='pending'");
  await rows("UPDATE products SET free_shipping=false");
  await reserve(buyer, address, false, "1").catch(() => null);
  const prod = await one<{ id: string; price: number }>("SELECT id,price FROM products WHERE status='available' AND owner_id IS DISTINCT FROM $1 ORDER BY id LIMIT 1", [buyer.id]);
  if (!prod) throw new Error("SEM PECAS");
  await rows("INSERT INTO cart VALUES($1,$2)", [other.id, prod.id]);
  await expect(reserve(other, address, false, "1", code)).rejects.toThrow("pessoal");
  await rows("DELETE FROM cart WHERE user_id=$1", [other.id]);
  await rows("INSERT INTO cart VALUES($1,$2)", [buyer.id, prod.id]);
  await rows("UPDATE coupons SET expires_at=now()-interval '1 minute' WHERE code=$1", [code]);
  await expect(reserve(buyer, address, false, "1", code)).rejects.toThrow("expirou");
  await rows("UPDATE coupons SET expires_at=now()+interval '1 day' WHERE code=$1", [code]);
  // Compra já paga: deixa de ser a primeira. Sem pagamento, não conta.
  const { id: old } = await one<{ id: string }>("INSERT INTO orders(user_id,status,subtotal,shipping,external_amount,address,expires_at) VALUES($1,'paid',100,0,100,'{}',now()) RETURNING id", [buyer.id]);
  await expect(reserve(buyer, address, false, "1", code)).rejects.toThrow("primeira compra");
  await rows("UPDATE orders SET status='cancelled' WHERE id=$1", [old]);
  // Mesmo escolhendo SEDEX, o cupom de frete grátis usa a opção mais barata.
  const id = await reserve(buyer, address, false, "2", code);
  expect(await one("SELECT shipping,discount,shipping_discount,external_amount FROM orders WHERE id=$1", [id])).toEqual({ shipping: FRETE, discount: 0, shipping_discount: FRETE, external_amount: prod.price });
  const { redeemableCoupon } = await import("../../lib/coupons");
  await expect((await database()).transaction((tx) => redeemableCoupon(code, buyer.id, prod.price, FRETE, tx))).rejects.toThrow(/esgotou|já usou/);
 });
});
