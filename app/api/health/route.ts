import { one } from "../../../lib/db";
import { databaseErrorCode } from "../../../lib/database.mjs";
import { labelAccount, shippingStatus } from "../../../lib/shipping";
import { lastLabelFailure } from "../../../lib/inbound-labels";
import { mercadoPagoStatus } from "../../../lib/payments/mercadopago";
import { isSmtpConfigured, lastMailStatus } from "../../../lib/mailer";

/** GET /api/health?etiqueta=1 também confere se a conta SuperFrete pode emitir etiquetas (sem expor valores). */
async function labelStatus() {
  try {
    const account = await labelAccount();
    return account.status === "pronta" && account.balanceCents !== null && account.balanceCents < 3000 ? "saldo_baixo" : account.status;
  } catch { return "indisponivel"; }
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    await one("SELECT 1 FROM products LIMIT 1");
    return Response.json({ status: "ok", email: isSmtpConfigured() ? "configurado" : "nao_configurado", ultimo_envio: lastMailStatus() ?? null, frete: shippingStatus(), ...(new URL(request.url).searchParams.get("etiqueta") === "1" ? { etiqueta: await labelStatus(), mercado_pago: await mercadoPagoStatus(), etiqueta_ultima_falha: await lastLabelFailure().catch(() => null) } : {}) }, { headers });
  } catch (error) {
    console.error("[dnovo:health] Banco indisponível.", { code: databaseErrorCode(error) });
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
