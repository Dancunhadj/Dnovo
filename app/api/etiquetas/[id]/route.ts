import { z } from "zod";
import { currentUser, permitted } from "../../../../lib/auth";
import { one } from "../../../../lib/db";
import { printUrl, type InboundLabel } from "../../../../lib/inbound-labels";

/** GET /api/etiquetas/:id → PDF da etiqueta no SuperFrete, só para a dona e a equipe de recebimento. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await currentUser();
  if (!actor || !z.uuid().safeParse(id).success) return new Response(null, { status: 404 });
  const label = await one<InboundLabel>("SELECT * FROM inbound_labels WHERE id=$1", [id]);
  if (!label || (label.owner_id !== actor.id && !permitted(actor, "receive"))) return new Response(null, { status: 404 });
  if (!["issued", "dispatched"].includes(label.status)) return new Response("Etiqueta ainda não emitida.", { status: 409 });
  try {
    return new Response(null, { status: 303, headers: { Location: await printUrl(label), "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[dnovo:etiqueta] Falha ao imprimir.", error);
    return new Response("Não foi possível abrir a etiqueta agora. Tente de novo em alguns minutos.", { status: 502 });
  }
}
