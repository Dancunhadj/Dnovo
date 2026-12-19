import { z } from "zod";
import { currentUser, permitted } from "../../../../lib/auth";
import { one } from "../../../../lib/db";
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!z.uuid().safeParse(id).success) return new Response(null,{status:404});
  const photo=await one<{data:Uint8Array;mime:string;owner_id:string;published:boolean}>(`SELECT f.data,f.mime,s.owner_id,
    EXISTS(SELECT 1 FROM products p WHERE p.submission_id=f.submission_id AND p.status<>'withdrawn' AND (p.image='/api/fotos/'||f.id::text OR f.stage='submission')) published
    FROM photos f JOIN submissions s ON s.id=f.submission_id WHERE f.id=$1`,[id]);
  if(!photo) return new Response(null,{status:404});
  if(!photo.published) {
    const actor=await currentUser();
    if(!actor||(actor.id!==photo.owner_id&&!["review","inspect","receive","publish"].some(p=>permitted(actor,p)))) return new Response(null,{status:404});
  }
  return new Response(new Uint8Array(photo.data),{headers:{"Content-Type":photo.mime,"Cache-Control":photo.published?"public, max-age=300":"private, no-store","Content-Security-Policy":"default-src 'none'"}});
}
