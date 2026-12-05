import { createHmac,timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { confirmPayment } from "../../../../lib/shop";
export async function POST(request:Request) {
  const secret=process.env.DNOVO_WEBHOOK_SECRET;
  if(process.env.DNOVO_PAYMENT_SANDBOX!=="1"||!secret) return new Response(null,{status:404});
  const timestamp=request.headers.get("x-dnovo-timestamp")??"";
  const signature=request.headers.get("x-dnovo-signature")??"";
  if(!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300||!/^[a-f0-9]{64}$/.test(signature)) return new Response(null,{status:401});
  const body=await request.text();
  if(Buffer.byteLength(body)>4096) return new Response(null,{status:413});
  const expected=createHmac("sha256",secret).update(timestamp+"."+body).digest();
  if(!timingSafeEqual(expected,Buffer.from(signature,"hex"))) return new Response(null,{status:401});
  try {
    const event=z.object({id:z.string().min(1).max(100),orderId:z.uuid(),amount:z.number().int().nonnegative()}).parse(JSON.parse(body));
    await confirmPayment(event.orderId,"webhook-sandbox:"+event.id,event.amount);
    return Response.json({ok:true});
  } catch { return Response.json({ok:false},{status:422}); }
}
