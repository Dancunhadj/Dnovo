import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMercadoPagoSignature } from "../../lib/payments/mercadopago";

describe("assinatura webhook Mercado Pago", () => {
  const secret = "mp-webhook-secret-test";
  const nowMs = 1_760_000_000_000;
  const ts = Math.floor(nowMs / 1000);
  const dataId = "987654321";
  const requestId = "req-abc-123";

  function sign(manifest: string) {
    return createHmac("sha256", secret).update(manifest).digest("hex");
  }

  it("aceita assinatura HMAC-SHA256 válida dentro da janela de 300s", () => {
    const v1 = sign(`id:${dataId};request-id:${requestId};ts:${ts};`);
    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowMs,
      }),
    ).toBe(true);
  });

  it("rejeita assinatura adulterada ou header ausente", () => {
    const v1 = sign(`id:${dataId};request-id:${requestId};ts:${ts};`);
    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${ts},v1=${"0".repeat(64)}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowMs,
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        xSignature: null,
        xRequestId: requestId,
        dataId,
        secret,
        nowMs,
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: "other-req",
        dataId,
        secret,
        nowMs,
      }),
    ).toBe(false);
  });

  it("rejeita assinatura expirada fora da janela anti-replay (> 300s)", () => {
    const staleTs = ts - 301;
    const v1 = sign(`id:${dataId};request-id:${requestId};ts:${staleTs};`);
    expect(
      verifyMercadoPagoSignature({
        xSignature: `ts=${staleTs},v1=${v1}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowMs,
      }),
    ).toBe(false);
  });
});
