import { z } from "zod";
import { confirmPayment } from "../../../../lib/shop";
import { confirmLabelPayment } from "../../../../lib/inbound-labels";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
  verifyMercadoPagoSignature,
} from "../../../../lib/payments/mercadopago";

export async function POST(request: Request) {
  if (!isMercadoPagoConfigured()) {
    return Response.json({ ok: false, error: "Mercado Pago não configurado." }, { status: 503 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody) > 65_536) {
    return new Response(null, { status: 413 });
  }

  let parsed: Record<string, unknown> = {};
  if (rawBody.trim()) {
    try {
      parsed = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return Response.json({ ok: false }, { status: 400 });
    }
  }

  const url = new URL(request.url);
  const type = String(parsed.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const action = String(parsed.action ?? "");
  const isPaymentEvent = type === "payment" || action.startsWith("payment.");
  if (!isPaymentEvent) {
    return Response.json({ ok: true, ignored: true });
  }

  const bodyData = parsed.data && typeof parsed.data === "object" ? (parsed.data as Record<string, unknown>) : null;
  const paymentId = String(bodyData?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (!/^\d+$/.test(paymentId)) {
    return Response.json({ ok: false, error: "Identificador de pagamento inválido." }, { status: 400 });
  }

  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (secret) {
    const valid = verifyMercadoPagoSignature({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId: paymentId,
      secret,
    });
    if (!valid) {
      return new Response(null, { status: 401 });
    }
  }

  try {
    const payment = await getMercadoPagoPayment(paymentId);
    if (payment.status === "approved" && z.uuid().safeParse(payment.externalReference).success
      && !(await confirmLabelPayment(payment.externalReference, "mp:" + payment.id, payment.amountCents, "mercadopago"))) {
      await confirmPayment(payment.externalReference, "mp:" + payment.id, payment.amountCents, undefined, {
        provider: "mercadopago",
        providerPaymentId: payment.id,
      });
    }
    return Response.json({ ok: true, status: payment.status });
  } catch {
    return Response.json({ ok: false }, { status: 422 });
  }
}
