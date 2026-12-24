import { database, one, rows, type Queryable } from "./db";
import { isFreeShippingCoupon, redeemableCoupon } from "./coupons";
import { assertPermission, type User } from "./auth";
import { audit, balances, commercial, transfer } from "./workflow";
import { noticeSale } from "./commissions";
import {
  brl,
  calculateCoinPriceCents,
  calculateOrderCashback,
  calculatePrice,
  initialPriceFor,
  share,
  splitCredits,
} from "../domain/rules";
import { formatDays, quoteShipping, type ShippingOption } from "./shipping";
import { createCheckoutPreference, isMercadoPagoConfigured, isPaymentEnabled } from "./payments/mercadopago";

/** Status em que a peça ainda aparece para clientes (carrinho e favoritos). Vendidas e retiradas saem da loja. */
export const SHOPPABLE_SQL = "('available','reserved')";
/** Minutos em que uma peça colocada no carrinho fica indisponível para as outras clientes. */
export const CART_HOLD_MINUTES = 10;
const HOLD_SQL = `h.added_at>now()-make_interval(mins=>${CART_HOLD_MINUTES})`;
/** Filtro das vitrines (alias `p`): esconde peças que estão no carrinho de alguém há menos de 10 minutos. */
/** Peças de demonstração (demo ou marcas "Acervo 01/02/03") nunca aparecem na loja fora do modo demo. */
export const DEMO_BRANDS = ["Acervo 01", "Acervo 02", "Acervo 03"];
export function hideDemoSql(alias = "p") {
  if (process.env.DNOVO_DEMO === "1") return "TRUE";
  const c = alias ? alias + "." : "";
  return `NOT ${c}demo AND ${c}brand NOT IN (${DEMO_BRANDS.map((b) => `'${b}'`).join(",")})`;
}
export const NOT_IN_CART_HOLD_SQL = `NOT EXISTS(SELECT 1 FROM cart h WHERE h.product_id=p.id AND ${HOLD_SQL})`;
/** Reserva de carrinho ativa da peça: quem segura e quantos minutos faltam. */
export async function cartHold(productId:string,tx?:Queryable) {
  return one<{user_id:string;minutes:number}>(`SELECT h.user_id,GREATEST(1,ceil(extract(epoch from (h.added_at+make_interval(mins=>${CART_HOLD_MINUTES})-now()))/60))::int minutes
    FROM cart h WHERE h.product_id=$1 AND ${HOLD_SQL} ORDER BY h.added_at DESC LIMIT 1`,[productId],tx);
}
/**
 * Coloca a peça no carrinho e a segura por 10 minutos. Se outra cliente a colocou no carrinho há menos de 10 minutos,
 * recusa; carrinhos antigos de outras clientes perdem a peça (a reserva delas já venceu).
 */
export async function addToCart(user:User,productId:string) {
  await (await database()).transaction(async tx=>{
    const product=await one("SELECT id FROM products WHERE id=$1 AND status='available' AND owner_id IS DISTINCT FROM $2 FOR UPDATE",[productId,user.id],tx);
    if(!product) throw new Error("Esta peça está indisponível para compra.");
    const hold=await cartHold(productId,tx);
    if(hold&&hold.user_id!==user.id) throw new Error(`Esta peça está no carrinho de outra cliente. Ela volta a ficar disponível em até ${hold.minutes} min.`);
    await rows("DELETE FROM cart WHERE product_id=$1 AND user_id<>$2",[productId,user.id],tx);
    await rows("INSERT INTO cart(user_id,product_id,added_at) VALUES($1,$2,now()) ON CONFLICT(user_id,product_id) DO UPDATE SET added_at=now()",[user.id,productId],tx);
  });
}
/**
 * Ao abrir o carrinho, peças cuja reserva de 10 min venceu e que ninguém mais segurou ganham nova reserva
 * (o mesmo que adicioná-las de novo), para a cliente sempre ver a contagem regressiva.
 */
export async function renewCartHolds(userId:string) {
  await rows(`UPDATE cart c SET added_at=now() WHERE c.user_id=$1 AND c.added_at<=now()-make_interval(mins=>${CART_HOLD_MINUTES})
    AND EXISTS(SELECT 1 FROM products p WHERE p.id=c.product_id AND p.status='available')
    AND NOT EXISTS(SELECT 1 FROM cart h WHERE h.product_id=c.product_id AND h.user_id<>c.user_id AND ${HOLD_SQL})`,[userId]);
}
const releaseCache = globalThis as typeof globalThis & { dnovoReleasedAt?: number };
/** Devolve à loja peças de checkouts não pagos cujo prazo venceu. Roda no máximo uma vez por minuto por servidor. */
export async function releaseExpiredReservations() {
  const now=Date.now();
  if(now-(releaseCache.dnovoReleasedAt??0)<60_000) return;
  releaseCache.dnovoReleasedAt=now;
  try { await (await database()).transaction(tx=>expireSandboxOrders(tx)); }
  catch(error) { console.error("[dnovo:shop] Não foi possível liberar reservas vencidas.", error); }
}
export type Product = {
  id: string;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  item: string;
  gender: string;
  age_group: string;
  size: string;
  color: string;
  material: string;
  condition: string;
  description: string;
  image: string | null;
  image_alt?: string | null;
  initial_price: number;
  price: number;
  status: string;
  demo: boolean;
  owner_id?: string | null;
  cashback_promotion_id?: string | null;
  cashback_name?: string | null;
  cashback_min_amount?: number | null;
  cashback_bps?: number | null;
  free_shipping?: boolean;
  retail_price?: number | null;
};
export const PRODUCT_SELECT = `SELECT p.*,
  cp.name AS cashback_name,
  cp.min_amount AS cashback_min_amount,
  cp.cashback_bps AS cashback_bps,
  (SELECT concat('/api/fotos/', f.id) FROM photos f
    WHERE f.submission_id = p.submission_id AND f.stage = 'submission' AND concat('/api/fotos/', f.id) <> p.image
    ORDER BY f.position LIMIT 1) AS image_alt
  FROM products p
  LEFT JOIN cashback_promotions cp ON cp.id = p.cashback_promotion_id AND cp.active = true`;
export type Order = {
  id: string;
  user_id: string;
  status: string;
  subtotal: number;
  shipping: number;
  external_amount: number;
  cashback_amount?: number;
  discount?: number;
  shipping_discount?: number;
  coupon_code?: string | null;
  expires_at: string;
  created_at: string;
  tracking: string;
  delivered_at: string;
  payment_provider?: string | null;
  provider_preference_id?: string | null;
  provider_checkout_url?: string | null;
  provider_payment_id?: string | null;
};
type Snapshot = {
  product_id: string;
  price: number;
  mode: string;
  commission_bps: number;
  owner_id: string | null;
  agreement_id: string | null;
  cashback_bps?: number | null;
  cashback_min_amount?: number | null;
};

/**
 * Situação do anúncio (alias p). Excluir, devolver e reembolsar deixam a peça em 'withdrawn';
 * só a exclusão registra 'deleted' na auditoria, e ela aparece como "Excluída".
 */
export const PRODUCT_STATUS_SQL = `CASE WHEN p.status='withdrawn' AND EXISTS(SELECT 1 FROM audit a WHERE a.entity_id=p.id AND a.entity='product' AND a.action='deleted') THEN 'deleted' ELSE p.status END`;
/** Situação da peça cadastrada para a dona (alias s): a etapa, ou "Excluída" se o anúncio foi excluído. */
export const OWNER_STATUS_SQL = `CASE WHEN s.status='PUBLISHED' AND EXISTS(SELECT 1 FROM products p WHERE p.submission_id=s.id AND ${PRODUCT_STATUS_SQL}='deleted') THEN 'deleted' ELSE s.status END`;
/**
 * Situação da peça para a equipe (envio `s`): depois de publicada, vale a do anúncio.
 * Reservada quer dizer que há um pedido aguardando pagamento; se ele vencer, volta a "Publicada".
 */
export const STAFF_STATUS_SQL = `COALESCE((SELECT CASE p.status WHEN 'reserved' THEN 'pending' ELSE 'sold' END FROM products p
  WHERE p.submission_id=s.id AND s.status='PUBLISHED' AND p.status IN ('reserved','sold') LIMIT 1),${OWNER_STATUS_SQL})`;
/**
 * Uma peça vendida sai da loja: só a compradora, a dona da peça (consignação) e a equipe
 * continuam vendo o anúncio (por exemplo, pelos links do pedido ou da peça cadastrada).
 */
export async function canViewSoldProduct(viewer:User|null|undefined,product:{id:string;owner_id?:string|null}) {
  if(!viewer) return false;
  if(viewer.role!=="cliente") return true;
  if(product.owner_id&&product.owner_id===viewer.id) return true;
  return Boolean(await one("SELECT 1 FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.product_id=$1 AND o.user_id=$2 AND o.status<>'cancelled' LIMIT 1",[product.id,viewer.id]));
}
export async function expireSandboxOrders(tx:Queryable) {
  if(!isPaymentEnabled()) return;
  const expired = await rows<{id:string; user_id:string}>(`SELECT id,user_id FROM orders WHERE status='pending' AND expires_at<=now() ORDER BY id FOR UPDATE SKIP LOCKED`,[],tx);
  for(const order of expired) {
    await rows("UPDATE orders SET status='cancelled' WHERE id=$1",[order.id],tx);
    await rows("UPDATE products SET status='available' WHERE id IN (SELECT product_id FROM reservations WHERE order_id=$1 AND active)",[order.id],tx);
    await rows("UPDATE reservations SET active=false WHERE order_id=$1",[order.id],tx);
    for(const credit of await rows<{account:string;amount:number}>("SELECT account,amount FROM order_credits WHERE order_id=$1",[order.id],tx)) {
      await transfer(tx,"expiry:"+order.id+":"+credit.account,order.user_id,"reserved",credit.account,credit.amount,order.id);
    }
    await audit(tx,null,"order",order.id,"expired");
  }
}
/** Recalcula o frete no servidor (não confia no valor do navegador) para o serviço escolhido no checkout, ou para o mais barato com cupom de frete grátis. */
async function chosenShipping(user:User,postal:string,serviceId:string|undefined,cheapest:boolean) {
  const count=await one<{n:number;paid:number}>(`SELECT count(*)::int n,COALESCE(sum(CASE WHEN p.free_shipping THEN 0 ELSE 1 END),0)::int paid FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=$1 AND p.status IN ${SHOPPABLE_SQL}`,[user.id]);
  const pieces=Number(count?.n??0);
  const paid=Number(count?.paid??0);
  if(!pieces) return null;
  // Peças com promoção de frete grátis não entram na cotação; se todas forem, o frete sai de graça.
  if(!paid) return {option:null,pieces};
  const options=await quoteShipping(postal,paid);
  const option=cheapest?options[0]:options.find(o=>o.id===serviceId); // já vêm da mais barata para a mais cara
  if(!option) throw new Error("Escolha uma forma de envio.");
  return {option,pieces};
}
export async function reserve(user:User,address:Record<string,unknown>,useCredit:boolean,shippingService?:string,couponCode?:string) {
  if(!isPaymentEnabled()) throw new Error("Checkout indisponível. O provedor de pagamentos ainda não foi ativado.");
  const quote=await chosenShipping(user,String(address.postal??""),shippingService,Boolean(couponCode&&await isFreeShippingCoupon(couponCode)));
  const option:ShippingOption|null=quote?.option??null;
  const delivery=option?{...address,shipping:{service:option.id,name:option.name,company:option.company,price:option.priceCents,prazo:formatDays(option)}}:quote?{...address,shipping:{name:"Frete grátis (promoção)",price:0}}:address;
  return (await database()).transaction(async tx=>{
    await expireSandboxOrders(tx);
    await rows("SELECT id FROM users WHERE id=$1 FOR UPDATE",[user.id],tx);
    // Peças vendidas ou retiradas não podem travar o checkout de quem ainda as tinha no carrinho.
    await rows(`DELETE FROM cart WHERE user_id=$1 AND product_id IN (SELECT id FROM products WHERE status NOT IN ${SHOPPABLE_SQL})`,[user.id],tx);
    const products = await rows<Snapshot & {status:string}>(`SELECT p.id product_id,p.price,p.mode,p.commission_bps,p.owner_id,p.agreement_id,p.status,
      cp.cashback_bps,cp.min_amount cashback_min_amount
      FROM products p
      JOIN cart c ON c.product_id=p.id
      LEFT JOIN cashback_promotions cp ON cp.id=p.cashback_promotion_id AND cp.active=true
      WHERE c.user_id=$1 ORDER BY p.id FOR UPDATE OF p`,[user.id],tx);
    if(!products.length) throw new Error("Seu carrinho está vazio. As peças vendidas foram retiradas da loja.");
    if(quote&&quote.pieces!==products.length) throw new Error("Seu carrinho mudou. Confira o frete e tente novamente.");
    if(products.some(p=>p.owner_id===user.id)) throw new Error("O carrinho contém uma peça sua, que não pode ser comprada por você.");
    if(products.some(p=>p.status!=="available")) throw new Error("Uma peça do carrinho está reservada por outra cliente no momento. Remova-a para continuar.");
    for(const p of products) {
      const hold=await cartHold(p.product_id,tx);
      if(hold&&hold.user_id!==user.id) throw new Error("Uma peça do carrinho está no carrinho de outra cliente no momento. Remova-a para continuar.");
    }
    const config=await commercial(tx);
    const wallet=useCredit?await balances(user.id,tx):{};
    const rawSubtotal=products.reduce((sum,p)=>sum+p.price,0);
    const coinSubtotal=products.reduce((sum,p)=>sum+calculateCoinPriceCents(p.price,config.coinDiscountBps),0);
    const coinOnlyCredits=useCredit&&coinSubtotal>0?splitCredits(coinSubtotal,{principal:wallet.principal??0,promo:wallet.promo??0},config.promoLimitBps):null;
    const isFullCoinExchange=Boolean(coinOnlyCredits&&coinOnlyCredits.promo+coinOnlyCredits.principal===coinSubtotal);
    const subtotal=isFullCoinExchange?coinSubtotal:rawSubtotal;
    const shipping=option?option.priceCents:0;
    // Cupom de desconto: abate do subtotal das peças antes dos créditos. A loja absorve o desconto (repasses usam o preço da peça).
    const redeemed=couponCode?await redeemableCoupon(couponCode,user.id,subtotal,shipping,tx):null;
    const discount=redeemed?.discount??0;
    const shippingDiscount=redeemed?.shippingDiscount??0;
    const payable=subtotal-discount;
    const credits=!useCredit?null:redeemed?splitCredits(payable,isFullCoinExchange?{principal:wallet.principal??0,promo:wallet.promo??0}:wallet,config.promoLimitBps):isFullCoinExchange?coinOnlyCredits:splitCredits(subtotal,wallet,config.promoLimitBps);
    const externalAmount=payable+shipping-shippingDiscount-(credits?credits.promo+credits.principal+credits.financial:0);
    const cashbackAmount=calculateOrderCashback(products,subtotal);
    const order=await one<{id:string}>(`INSERT INTO orders(user_id,status,subtotal,shipping,external_amount,cashback_amount,address,expires_at,coupon_id,coupon_code,discount,shipping_discount) VALUES($1,'pending',$2,$3,$4,$5,$6,now()+make_interval(mins=>$7),$8,$9,$10,$11) RETURNING id`,
      [user.id,subtotal,shipping,externalAmount,cashbackAmount,JSON.stringify(delivery),config.reserveMinutes,redeemed?.coupon.id??null,redeemed?.coupon.code??null,discount,shippingDiscount],tx);
    for(const product of products) {
      await rows("INSERT INTO order_items VALUES($1,$2,$3,$4,$5,$6,$7)",[order.id,product.product_id,product.price,product.mode,product.commission_bps,product.owner_id,product.agreement_id],tx);
      await rows("INSERT INTO reservations(order_id,product_id) VALUES($1,$2)",[order.id,product.product_id],tx);
      await rows("UPDATE products SET status='reserved' WHERE id=$1",[product.product_id],tx);
    }
    for(const [account, amount] of Object.entries(credits??{})) if(amount>0) {
      await rows("INSERT INTO order_credits VALUES($1,$2,$3)",[order.id,account,amount],tx);
      await transfer(tx,"reserve:"+order.id+":"+account,user.id,account,"reserved",amount,order.id);
    }
    await rows("DELETE FROM cart WHERE user_id=$1",[user.id],tx);
    await audit(tx,user.id,"order",order.id,"reserved");
    return order.id;
  });
}
export async function initiateMercadoPagoCheckout(actor:User,orderId:string):Promise<string> {
  if(!isMercadoPagoConfigured()) throw new Error("Mercado Pago não configurado.");
  const order=await one<Order>("SELECT * FROM orders WHERE id=$1 AND user_id=$2",[orderId,actor.id]);
  if(!order||order.status!=="pending") throw new Error("Pedido indisponível para pagamento.");
  if(new Date(order.expires_at).getTime()<=Date.now()) throw new Error("Reserva expirada.");
  if(order.external_amount<=0) throw new Error("Este pedido já foi integralmente coberto por créditos.");
  if(order.provider_checkout_url) return order.provider_checkout_url;
  const items=await rows<{name:string}>("SELECT p.name FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=$1",[orderId]);
  const {preferenceId,checkoutUrl}=await createCheckoutPreference({
    orderId,
    buyerEmail:actor.email,
    itemNames:items.map(i=>i.name),
    externalAmountCents:order.external_amount,
    expiresAt:order.expires_at,
  });
  await (await database()).transaction(async tx=>{
    await rows("UPDATE orders SET payment_provider='mercadopago',provider_preference_id=$2,provider_checkout_url=$3 WHERE id=$1 AND status='pending'",[orderId,preferenceId,checkoutUrl],tx);
    await audit(tx,actor.id,"order",orderId,"payment.preference_created",{preferenceId});
  });
  return checkoutUrl;
}
export async function confirmPayment(orderId:string,eventId:string,amount:number,userId?:string,opts?:{provider?:"sandbox"|"mercadopago"|"credits";providerPaymentId?:string}) {
  const provider=opts?.provider??"sandbox";
  if(provider==="sandbox"&&process.env.DNOVO_PAYMENT_SANDBOX!=="1") throw new Error("Sandbox desabilitado.");
  if(provider==="mercadopago"&&!isMercadoPagoConfigured()) throw new Error("Mercado Pago não configurado.");
  if(provider==="credits"&&amount!==0) throw new Error("Pagamento por créditos inválido.");
  return (await database()).transaction(async tx=>{
    const order=await one<Order>("SELECT * FROM orders WHERE id=$1 FOR UPDATE",[orderId],tx);
    if(!order||(userId&&order.user_id!==userId)||order.external_amount!==amount) throw new Error("Pagamento não corresponde ao pedido.");
    const existing=await one<{order_id:string}>("SELECT order_id FROM payment_events WHERE id=$1",[eventId],tx);
    if(existing?.order_id===orderId) return;
    if(existing) throw new Error("Evento já associado a outro pedido.");
    if(order.status!=="pending") {
      if(["paid","shipped","delivered"].includes(order.status)) return;
      if(provider==="mercadopago"&&order.status==="cancelled") {
        await audit(tx,userId??null,"order",orderId,"payment.late_requires_refund",{eventId,providerPaymentId:opts?.providerPaymentId,amount});
        return;
      }
      throw new Error("Pedido indisponível para pagamento.");
    }
    if(new Date(order.expires_at).getTime()<=Date.now()) throw new Error("Reserva expirada.");
    await rows("INSERT INTO payment_events(id,order_id) VALUES($1,$2)",[eventId,orderId],tx);
    const items=await rows<Snapshot>("SELECT * FROM order_items WHERE order_id=$1",[orderId],tx);
    for(const product of items) {
      const reservation=await one("UPDATE reservations SET active=false WHERE order_id=$1 AND product_id=$2 AND active RETURNING product_id",[orderId,product.product_id],tx);
      if(!reservation) throw new Error("Reserva indisponível.");
      await rows("UPDATE products SET status='sold' WHERE id=$1 AND status='reserved'",[product.product_id],tx);
      // Peça única: depois de paga, sai do carrinho de todas as outras clientes.
      await rows("DELETE FROM cart WHERE product_id=$1",[product.product_id],tx);
      await noticeSale(tx,orderId,product);
      if(product.mode==="consigned"&&product.owner_id) {
        const payout=product.price-share(product.price,product.commission_bps);
        if(payout>0) {
          await rows("INSERT INTO payouts(order_id,product_id,owner_id,amount) VALUES($1,$2,$3,$4)",[orderId,product.product_id,product.owner_id,payout],tx);
          await transfer(tx,"payout:pending:"+product.product_id,product.owner_id,"company","pending",payout,orderId);
        }
      }
    }
    for(const credit of await rows<{account:string;amount:number}>("SELECT account,amount FROM order_credits WHERE order_id=$1",[orderId],tx)) {
      await transfer(tx,"sale:"+orderId+":"+credit.account,order.user_id,"reserved","company",credit.amount,orderId);
    }
    if((order.cashback_amount??0)>0) {
      await transfer(tx,"cashback:"+orderId,order.user_id,"company","promo",order.cashback_amount!,orderId);
    }
    await rows("UPDATE orders SET status='paid',payment_provider=$2,provider_payment_id=COALESCE($3,provider_payment_id) WHERE id=$1",[orderId,provider,opts?.providerPaymentId??null],tx);
    await audit(tx,userId??null,"order",orderId,"payment."+provider);
  });
}
export async function fulfill(user:User,id:string,action:string,tracking:string) {
  assertPermission(user,action==="release"?"finance":"ship");
  await (await database()).transaction(async tx=>{
    const order=await one<Order>("SELECT * FROM orders WHERE id=$1 FOR UPDATE",[id],tx);
    if(!order) throw new Error("Pedido indisponível.");
    if(action==="ship"&&order.status==="paid"&&/^[\w -]{4,70}$/.test(tracking)) {
      await rows("UPDATE orders SET status='shipped',tracking=$2 WHERE id=$1",[id,tracking],tx);
    } else if(action==="deliver"&&order.status==="shipped") {
      await rows("UPDATE orders SET status='delivered',delivered_at=now() WHERE id=$1",[id],tx);
    } else if(action==="release"&&order.status==="delivered") {
      const config=await commercial(tx);
      if(new Date(order.delivered_at).getTime()+config.releaseDays*86400000>Date.now()) throw new Error("O prazo de liberação após entrega ainda está em andamento.");
      if(order.payment_provider!=="mercadopago"&&order.payment_provider!=="credits"&&process.env.DNOVO_PAYMENT_SANDBOX!=="1") throw new Error("A liberação exige conciliação do provedor.");
      const payouts=await rows<{id:string;owner_id:string;amount:number;option:string;bonus_bps:number}>(`SELECT p.*,a.option,pr.bonus_bps FROM payouts p JOIN order_items i USING(order_id,product_id)
        LEFT JOIN agreements a ON a.id=i.agreement_id LEFT JOIN proposals pr ON pr.id=a.proposal_id WHERE p.order_id=$1 AND p.status='pending' FOR UPDATE OF p`,[id],tx);
      for(const payout of payouts) {
        const credit=payout.option==="consign_credit";
        await transfer(tx,"release:"+payout.id,payout.owner_id,"pending",credit?"principal":"financial",payout.amount,id);
        if(credit) await transfer(tx,"release:bonus:"+payout.id,payout.owner_id,"company","promo",share(payout.amount,payout.bonus_bps),id);
        await rows("UPDATE payouts SET status='available' WHERE id=$1",[payout.id],tx);
      }
    } else throw new Error("Pedido ou rastreamento incompatível com a etapa.");
    await audit(tx,user.id,"order",id,action);
  });
}
export async function reprice(actorId:string|null) {
  return (await database()).transaction(async tx=>{
    const items=await rows<{id:string;initial_price:number;floor:number;price:number;curve:number[];days:number}>(`SELECT id,initial_price,floor,price,curve,
      floor(extract(epoch from (now()-published_at))/86400)::integer days FROM products WHERE status='available' ORDER BY id FOR UPDATE`,[],tx);
    let changed=0;
    for(const item of items) {
      const price=calculatePrice(item.initial_price,item.floor,item.days,item.curve);
      if(price>=item.price) continue;
      await rows("UPDATE products SET price=$2 WHERE id=$1",[item.id,price],tx);
      await rows("INSERT INTO price_history(product_id,prior,price,reason) VALUES($1,$2,$3,'depreciation')",[item.id,item.price,price],tx);
      await audit(tx,actorId,"product",item.id,"repriced",{before:item.price,after:price});
      changed++;
    }
    return changed;
  });
}

export type ProductEdit = {
  name: string; brand: string; category: string; item: string; gender: string; age_group: string; size: string; color: string; material: string;
  condition: string; description: string; price: number; featured: boolean; free_shipping?: boolean; /** Sem o campo, mantém o valor atual; null apaga. */ retail_price?: number | null; /** Medidas e defeitos a gravar no cadastro; o que não vier fica como está. */ details?: Record<string, string>;
};
/** Edição completa de uma peça pelo Super Admin. Registra histórico de preço e auditoria. */
export async function updateProduct(actor: User, id: string, edit: ProductEdit) {
  assertPermission(actor, "catalog");
  return (await database()).transaction(async tx => {
    const item = await one<{ id:string; slug:string; price:number; floor:number; mode:string; status:string; curve:number[]; days:number } & Record<string, unknown>>(
      `SELECT *, floor(extract(epoch from (now()-published_at))/86400)::integer days FROM products WHERE id=$1 FOR UPDATE`, [id], tx);
    if (!item) throw new Error("Peça não encontrada.");
    if (!Number.isInteger(edit.price) || edit.price <= 0) throw new Error("Informe um preço válido.");
    if (edit.retail_price != null && (!Number.isInteger(edit.retail_price) || edit.retail_price <= edit.price || edit.retail_price > 100000000))
      throw new Error("O valor no varejo precisa ser maior que o preço de venda. Deixe em branco se não souber.");
    const priceChanged = edit.price !== item.price;
    if (priceChanged && item.status !== "available") throw new Error("O preço só pode mudar enquanto a peça está disponível (não reservada nem vendida).");
    const overrideFloor = actor.role === "superadmin";
    if (priceChanged && item.mode === "consigned" && edit.price < item.floor && !overrideFloor)
      throw new Error(`Esta peça é consignada: o preço mínimo do contrato é ${brl(item.floor)}. Só o Super Admin pode vender abaixo dele.`);
    const floor = item.mode === "own" || overrideFloor ? Math.min(item.floor, edit.price) : item.floor;
    const initial = priceChanged ? initialPriceFor(edit.price, item.days, item.curve) : null;
    await rows(`UPDATE products SET name=$2,brand=$3,category=$4,size=$5,color=$6,material=$7,condition=$8,description=$9,featured=$10,
      floor=$11, price=$12, initial_price=COALESCE($13,initial_price), item=$14, gender=$15, age_group=$16, free_shipping=COALESCE($17,free_shipping), retail_price=$18 WHERE id=$1`,
      [id, edit.name, edit.brand, edit.category, edit.size, edit.color, edit.material, edit.condition, edit.description, edit.featured, floor, edit.price, initial, edit.item, edit.gender, edit.age_group, edit.free_shipping ?? null, edit.retail_price === undefined ? item.retail_price : edit.retail_price], tx);
    if (priceChanged) await rows("INSERT INTO price_history(product_id,prior,price,reason) VALUES($1,$2,$3,'manual')", [id, item.price, edit.price], tx);
    const fields = ["name","brand","category","item","gender","age_group","size","color","material","condition","description","featured","free_shipping","retail_price","price"] as const;
    const changes: Record<string, { before: unknown; after: unknown }> = Object.fromEntries(fields.filter(f => edit[f] !== undefined && item[f] !== edit[f]).map(f => [f, { before: item[f], after: edit[f] }]));
    if (edit.details && item.submission_id) {
      const before = (await one<{ details: Record<string, string> | null }>("SELECT details FROM submissions WHERE id=$1 FOR UPDATE", [item.submission_id], tx))?.details ?? {};
      for (const [key, after] of Object.entries(edit.details)) if ((before[key] ?? "") !== after) changes[key] = { before: before[key] ?? "", after };
      await rows("UPDATE submissions SET details=$2 WHERE id=$1", [item.submission_id, JSON.stringify({ ...before, ...edit.details })], tx);
    }
    await audit(tx, actor.id, "product", id, "edited", changes);
    return item.slug;
  });
}

/** Exclui a peça do site: sai da loja, do carrinho e dos favoritos. O registro fica para o histórico e a auditoria. */
export async function deleteProduct(actor: User, id: string) {
  assertPermission(actor, "catalog");
  return (await database()).transaction(async tx => {
    const item = await one<{ status: string; name: string }>("SELECT status,name FROM products WHERE id=$1 FOR UPDATE", [id], tx);
    if (!item) throw new Error("Peça não encontrada.");
    if (item.status === "reserved") throw new Error("A peça está reservada em um pedido. Aguarde o pedido terminar ou expirar.");
    if (item.status === "sold") throw new Error("Peça vendida não pode ser excluída.");
    await rows("UPDATE products SET status='withdrawn', featured=false WHERE id=$1", [id], tx);
    await rows("DELETE FROM cart WHERE product_id=$1", [id], tx);
    await rows("DELETE FROM favorites WHERE product_id=$1", [id], tx);
    await audit(tx, actor.id, "product", id, "deleted", { name: item.name, from: item.status });
    return item.name;
  });
}
