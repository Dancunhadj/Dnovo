import { createHmac, timingSafeEqual } from "node:crypto";

const MP_API = "https://api.mercadopago.com";

function accessToken() {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado.");
  return token;
}

export function isMercadoPagoConfigured() {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

export function isMercadoPagoSandboxToken() {
  return process.env.MERCADOPAGO_ACCESS_TOKEN?.trim().startsWith("TEST-") ?? false;
}

export function isPaymentEnabled() {
  return isMercadoPagoConfigured() || process.env.DNOVO_PAYMENT_SANDBOX === "1";
}

function siteBaseUrl() {
  return (process.env.DNOVO_SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

async function mpRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${MP_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(data?.message || `Mercado Pago respondeu com status ${response.status}.`);
  }
  return data as T;
}

/** Diagnóstico para /api/health: a conta responde e o endereço de retorno está certo? Sem expor dados. */
export async function mercadoPagoStatus() {
  if (!isMercadoPagoConfigured()) return "nao_configurado";
  if (!siteBaseUrl().startsWith("https://")) return "falta_DNOVO_SITE_URL";
  try {
    await mpRequest("/users/me", { method: "GET" });
    return isMercadoPagoSandboxToken() ? "ok_teste" : "ok";
  } catch { return "recusou_o_acesso"; }
}

export async function createCheckoutPreference(params: {
  orderId: string;
  buyerEmail: string;
  itemNames: string[];
  externalAmountCents: number;
  expiresAt: string;
  /** Só para cobranças que não são pedidos da loja. */
  title?: string;
  returnPath?: string;
}): Promise<{ preferenceId: string; checkoutUrl: string }> {
  const baseUrl = siteBaseUrl();
  const orderUrl = baseUrl + (params.returnPath ?? `/pedidos/${params.orderId}`);
  const isHttps = baseUrl.startsWith("https://");
  const description = params.itemNames.join(", ").slice(0, 250) || "Curadoria D Novo";

  const payload: Record<string, unknown> = {
    items: [
      {
        id: params.orderId,
        title: params.title ?? `Pedido D Novo #${params.orderId.slice(0, 8)}`,
        description,
        quantity: 1,
        currency_id: "BRL",
        unit_price: Number((params.externalAmountCents / 100).toFixed(2)),
      },
    ],
    external_reference: params.orderId,
    payer: { email: params.buyerEmail },
    statement_descriptor: "D NOVO",
    expires: true,
    expiration_date_to: new Date(params.expiresAt).toISOString(),
    back_urls: {
      success: orderUrl,
      pending: orderUrl,
      failure: orderUrl,
    },
  };

  if (isHttps) {
    payload.auto_return = "approved";
    payload.notification_url = `${baseUrl}/api/pagamentos/mercadopago`;
  }

  const data = await mpRequest<{
    id: string;
    init_point?: string;
    sandbox_init_point?: string;
  }>("/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": `pref-${params.orderId}` },
    body: JSON.stringify(payload),
  });

  const checkoutUrl = isMercadoPagoSandboxToken()
    ? data.sandbox_init_point || data.init_point
    : data.init_point;

  if (!data.id || !checkoutUrl) {
    throw new Error("O Mercado Pago não retornou a URL de pagamento.");
  }

  return { preferenceId: data.id, checkoutUrl };
}

export async function getMercadoPagoPayment(paymentId: string): Promise<{
  id: string;
  status: string;
  externalReference: string;
  amountCents: number;
  paymentMethod: string;
}> {
  const data = await mpRequest<{
    id: number | string;
    status: string;
    external_reference?: string | null;
    transaction_amount?: number;
    payment_method_id?: string;
  }>(`/v1/payments/${encodeURIComponent(paymentId)}`, { method: "GET" });

  return {
    id: String(data.id),
    status: String(data.status || ""),
    externalReference: String(data.external_reference || ""),
    amountCents: Math.round(Number(data.transaction_amount || 0) * 100),
    paymentMethod: String(data.payment_method_id || ""),
  };
}

export function verifyMercadoPagoSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
  secret: string;
  nowMs?: number;
}): boolean {
  if (!params.xSignature || !params.secret) return false;

  const parts = Object.fromEntries(
    params.xSignature
      .split(",")
      .map((part) => part.trim().split("=").map((s) => s.trim()))
      .filter((kv): kv is [string, string] => kv.length === 2 && Boolean(kv[0]) && Boolean(kv[1])),
  );

  const ts = parts.ts;
  const v1 = parts.v1?.toLowerCase();
  if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[a-f0-9]{64}$/.test(v1)) {
    return false;
  }

  const tsNum = Number(ts);
  const tsSeconds = ts.length > 10 ? Math.floor(tsNum / 1000) : tsNum;
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > 300) {
    return false;
  }

  const manifestSegments: string[] = [];
  if (params.dataId) manifestSegments.push(`id:${params.dataId.toLowerCase()}`);
  if (params.xRequestId) manifestSegments.push(`request-id:${params.xRequestId}`);
  manifestSegments.push(`ts:${ts}`);
  const manifest = `${manifestSegments.join(";")};`;

  const expected = createHmac("sha256", params.secret).update(manifest).digest();
  const actual = Buffer.from(v1, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function refundMercadoPagoPayment(paymentId: string, idempotencyKey: string) {
  return mpRequest<{ id: number | string; status: string }>(
    `/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
    {
      method: "POST",
      headers: { "X-Idempotency-Key": idempotencyKey },
      body: JSON.stringify({}),
    },
  );
}
