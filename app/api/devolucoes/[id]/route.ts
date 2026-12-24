import { z } from "zod";
import { currentUser } from "../../../../lib/auth";
import { printUrl } from "../../../../lib/inbound-labels";
import { printableReturn } from "../../../../lib/returns";

/** GET /api/devolucoes/:pedido → PDF da etiqueta de devolução, só para a compradora e a equipe de expedição. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await currentUser();
  if (!actor || !z.uuid().safeParse(id).success) return new Response(null, { status: 404 });
  const label = await printableReturn(actor, id);
  if (!label) return new Response(null, { status: 404 });
  try {
    return new Response(null, { status: 303, headers: { Location: await printUrl(label), "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[dnovo:devolucao] Falha ao imprimir.", error);
    return new Response("Não foi possível abrir a etiqueta agora. Tente de novo em alguns minutos.", { status: 502 });
  }
}
