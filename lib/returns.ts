import { assertPermission,type User } from "./auth";
import { database,one,rows } from "./db";
import type { Order } from "./shop";
import { audit,balances,transfer } from "./workflow";
import { isPaymentEnabled,refundMercadoPagoPayment } from "./payments/mercadopago";

export type BuyerReturn = {order_id:string;original_order_status:string;reason:string;tracking:string|null;inspection:string|null;status:string};
export async function advanceReturn(actor:User,orderId:string,action:string,value:string) {
  if(!isPaymentEnabled()) throw new Error("Fluxo de devolução indisponível.");
  await (await database()).transaction(async tx=>{
    const order=await one<Order>("SELECT * FROM orders WHERE id=$1 FOR UPDATE",[orderId],tx);
    if(!order) throw new Error("Pedido indisponível.");
    if(action==="inspect") assertPermission(actor,"inspect");
    else if(action==="refund") assertPermission(actor,"finance");
    else if(order.user_id!==actor.id) throw new Error("Pedido indisponível.");
    const returned=await one<BuyerReturn>("SELECT * FROM buyer_returns WHERE order_id=$1",[orderId],tx);
    if(action==="request"&&!returned&&["paid","shipped","delivered"].includes(order.status)&&value.length>=4) {
      await rows("INSERT INTO buyer_returns(order_id,original_order_status,reason) VALUES($1,$2,$3)",[orderId,order.status,value],tx);
      await rows("UPDATE orders SET status='return_requested' WHERE id=$1",[orderId],tx);
      await rows("UPDATE payouts SET status='blocked' WHERE order_id=$1 AND status='pending'",[orderId],tx);
    } else if(action==="tracking"&&returned?.status==="requested"&&returned.original_order_status!=="paid"&&/^[\w -]{4,70}$/.test(value)) {
      await rows("UPDATE buyer_returns SET status='in_transit',tracking=$2 WHERE order_id=$1",[orderId,value],tx);
    } else if(action==="inspect"&&(returned?.status==="in_transit"||(returned?.status==="requested"&&returned.original_order_status==="paid"))&&value.length>=4) {
      await rows("UPDATE buyer_returns SET status='inspected',inspection=$2 WHERE order_id=$1",[orderId,value],tx);
    } else if(action==="refund"&&returned?.status==="inspected") {
      const payouts=await rows<{id:string;owner_id:string;status:string;amount:number}>("SELECT id,owner_id,status,amount FROM payouts WHERE order_id=$1 FOR UPDATE",[orderId],tx);
      if(payouts.some(payout=>payout.status==="available")) throw new Error("Um repasse já foi liberado. Registre a ocorrência para conciliação financeira manual.");
      const credits=await rows<{account:string;amount:number}>("SELECT account,amount FROM order_credits WHERE order_id=$1",[orderId],tx);
      for(const credit of credits) {
        await transfer(tx,"refund:"+orderId+":"+credit.account,order.user_id,"company",credit.account,credit.amount,orderId);
      }
      if((order.cashback_amount??0)>0) {
        const wallet=await balances(order.user_id,tx);
        const clawback=Math.min(order.cashback_amount??0,Math.max(0,wallet.promo??0));
        if(clawback>0) {
          await transfer(tx,"refund:cashback:"+orderId,order.user_id,"promo","company",clawback,orderId);
        }
      }
      for(const payout of payouts.filter(payout=>payout.status==="blocked")) {
        await transfer(tx,"refund:payout:"+payout.id,payout.owner_id,"pending","company",payout.amount,orderId);
        await rows("UPDATE payouts SET status='reversed' WHERE id=$1",[payout.id],tx);
      }
      const refundProvider=order.external_amount===0?"credits":order.payment_provider==="mercadopago"?"mercadopago":"sandbox";
      if(refundProvider==="mercadopago") {
        if(!order.provider_payment_id) throw new Error("Pagamento externo não localizado para reembolso.");
        await refundMercadoPagoPayment(order.provider_payment_id,"refund-"+orderId);
      }
      await rows("INSERT INTO refunds(order_id,external_amount,provider) VALUES($1,$2,$3)",[orderId,order.external_amount,refundProvider],tx);
      // A peça fica fora do catálogo até a nova conferência operacional.
      await rows("UPDATE products SET status='withdrawn' WHERE status='sold' AND id IN (SELECT product_id FROM order_items WHERE order_id=$1)",[orderId],tx);
      await rows("UPDATE buyer_returns SET status='refunded' WHERE order_id=$1",[orderId],tx);
      await rows("UPDATE orders SET status='refunded' WHERE id=$1",[orderId],tx);
    } else if(action==="refund"&&returned?.status==="refunded") return;
    else throw new Error("A devolução não está na etapa exigida.");
    await audit(tx,actor.id,"order",orderId,"return."+action);
  });
}
