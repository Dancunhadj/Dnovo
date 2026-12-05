import { createHash,timingSafeEqual } from "node:crypto";
import { reprice } from "../../../lib/shop";
const hash=(value:string)=>createHash("sha256").update(value).digest();
export async function POST(request:Request) {
  const secret=process.env.DNOVO_JOB_SECRET;
  if(!secret||!timingSafeEqual(hash(request.headers.get("authorization")??""),hash("Bearer "+secret))) return new Response(null,{status:401});
  return Response.json({updated:await reprice(null)});
}
