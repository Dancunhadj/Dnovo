/**
 * Cálculo de frete pela SuperFrete (https://developers.superfrete.com).
 * Embalagem padrão: 20 x 30 x 35 cm, até 999 g, com até 5 peças (premissa definida em dez/2026). Acima de 5 peças, mais caixas; a API monta a caixa para várias peças.
 * Sem SUPERFRETE_TOKEN e SUPERFRETE_CEP_ORIGEM o checkout fica bloqueado (não há frete grátis).
 */
export const PIECE_WEIGHT_KG = 0.999;
/** Peças por caixa padrão. */
export const PIECES_PER_BOX = 5;
export const boxesFor = (pieces: number) => Math.max(1, Math.ceil(pieces / PIECES_PER_BOX));
const PIECE_BOX = { height: 20, width: 30, length: 35 };
/** 1 PAC, 2 SEDEX, 17 Mini Envios (Correios), 3 Jadlog, 31 Loggi. */
const DEFAULT_SERVICES = "1,2,17,3,31";

export type ShippingOption = { id: string; name: string; company: string; priceCents: number; days: number; minDays: number; maxDays: number };

export const onlyDigits = (value: unknown) => String(value ?? "").replace(/\D/g, "");

function settings() {
  const token = process.env.SUPERFRETE_TOKEN?.trim();
  const origin = onlyDigits(process.env.SUPERFRETE_CEP_ORIGEM);
  if (!token || origin.length !== 8) return null;
  const sandbox = process.env.SUPERFRETE_SANDBOX === "1";
  return {
    token,
    origin,
    url: (process.env.SUPERFRETE_API_URL?.trim() || (sandbox ? "https://sandbox.superfrete.com" : "https://api.superfrete.com")) + "/api/v0/calculator",
    services: process.env.SUPERFRETE_SERVICOS?.trim() || DEFAULT_SERVICES,
  };
}

export const isShippingConfigured = () => settings() !== null;
/** Diagnóstico para /api/health (sem expor valores). */
export function shippingStatus() {
  if (!process.env.SUPERFRETE_TOKEN?.trim()) return "falta_SUPERFRETE_TOKEN";
  if (onlyDigits(process.env.SUPERFRETE_CEP_ORIGEM).length !== 8) return "SUPERFRETE_CEP_ORIGEM_ausente_ou_invalido";
  return process.env.SUPERFRETE_SANDBOX === "1" ? "configurado_sandbox" : "configurado";
}

type ApiQuote = {
  id: number | string; name: string; price?: number | string; delivery_time?: number;
  delivery_range?: { min?: number; max?: number }; company?: { name?: string }; error?: string; has_error?: boolean;
};

/** Converte a resposta da SuperFrete em opções com preço, da mais barata para a mais cara. */
export function parseQuotes(data: unknown): ShippingOption[] {
  if (!Array.isArray(data)) return [];
  return (data as ApiQuote[])
    .filter((q) => !q.error && !q.has_error && q.price !== undefined && Number(q.price) > 0)
    .map((q) => {
      const days = Number(q.delivery_time ?? q.delivery_range?.max ?? 0);
      return {
        id: String(q.id),
        name: SERVICE_NAMES[String(q.id)] ?? q.name,
        company: COMPANY_NAMES[(q.company?.name ?? "").toLowerCase()] ?? q.company?.name ?? "",
        priceCents: Math.round(Number(q.price) * 100),
        days,
        minDays: Number(q.delivery_range?.min ?? days),
        maxDays: Number(q.delivery_range?.max ?? days),
      };
    })
    .sort((a, b) => a.priceCents - b.priceCents || a.days - b.days);
}

/** Nomes amigáveis (a API devolve, por exemplo, "JADLOG.PACKAGE" e "jadlog"). */
const SERVICE_NAMES: Record<string, string> = { "1": "PAC", "2": "SEDEX", "17": "Mini Envios", "3": "Jadlog", "31": "Loggi" };
const COMPANY_NAMES: Record<string, string> = { correios: "Correios", jadlog: "Jadlog", loggi: "Loggi" };

export class ShippingError extends Error {
  /** Diagnóstico da SuperFrete (status HTTP e motivo), sem dados sigilosos. */
  constructor(message: string, readonly detail?: string) { super(message); }
}
function reason(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  if (Array.isArray(data)) return data.map((q) => (q as ApiQuote)?.error).filter(Boolean).slice(0, 3).join(" | ");
  const d = data as Record<string, unknown>;
  const msg = d.message ?? d.error ?? d.errors;
  return typeof msg === "string" ? msg : JSON.stringify(msg ?? d).slice(0, 300);
}

/** saida: do D Novo até a compradora. entrada: de quem vende até o D Novo (frete pago por quem vende). */
export type ShippingDirection = "saida" | "entrada";

/** Cota o frete entre o D Novo e o CEP para `pieces` peças. Lança ShippingError com mensagem para a cliente. */
export async function quoteShipping(postal: string, pieces: number, direction: ShippingDirection = "saida"): Promise<ShippingOption[]> {
  const config = settings();
  if (!config) throw new ShippingError("Cálculo de frete indisponível no momento.");
  const customer = onlyDigits(postal);
  if (customer.length !== 8) throw new ShippingError("Informe um CEP válido.");
  const quantity = Math.max(1, Math.min(50, Math.floor(pieces) || 1));
  const [from, to] = direction === "entrada" ? [customer, config.origin] : [config.origin, customer];
  let response: Response;
  try {
    response = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.token,
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "DNovo/1.0 (" + (process.env.SMTP_USER?.trim() || "site@dnovo.com.br") + ")",
      },
      body: JSON.stringify({
        from: { postal_code: from },
        to: { postal_code: to },
        services: config.services,
        options: { own_hand: false, receipt: false, insurance_value: 0, use_insurance_value: false },
        products: [{ quantity: boxesFor(quantity), weight: PIECE_WEIGHT_KG, ...PIECE_BOX }],
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (error) {
    console.error("[dnovo:frete] Falha ao chamar a SuperFrete.", error);
    throw new ShippingError("Não foi possível calcular o frete agora. Tente novamente.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("[dnovo:frete] SuperFrete respondeu", response.status, data);
    const auth = response.status === 401 || response.status === 403;
    throw new ShippingError(auth ? "Cálculo de frete indisponível no momento." : "Não há opções de envio para este CEP.", `HTTP ${response.status}: ${reason(data)}`.slice(0, 400));
  }
  const options = parseQuotes(data);
  if (!options.length) throw new ShippingError("Não há opções de envio para este CEP.", `HTTP ${response.status}: ${reason(data)}`.slice(0, 400));
  return options;
}

export function formatDays(o: Pick<ShippingOption, "minDays" | "maxDays">) {
  if (o.minDays && o.maxDays && o.minDays !== o.maxDays) return `${o.minDays} a ${o.maxDays} dias úteis`;
  const n = o.maxDays || o.minDays;
  return n === 1 ? "1 dia útil" : `${n} dias úteis`;
}
