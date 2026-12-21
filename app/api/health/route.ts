import { one } from "../../../lib/db";
import { databaseErrorCode } from "../../../lib/database.mjs";
import { shippingStatus } from "../../../lib/shipping";
import { isSmtpConfigured, lastMailStatus } from "../../../lib/mailer";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await one("SELECT 1 FROM products LIMIT 1");
    return Response.json({ status: "ok", email: isSmtpConfigured() ? "configurado" : "nao_configurado", ultimo_envio: lastMailStatus() ?? null, frete: shippingStatus() }, { headers });
  } catch (error) {
    console.error("[dnovo:health] Banco indisponível.", { code: databaseErrorCode(error) });
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
