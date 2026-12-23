import { quoteShipping, ShippingError } from "../../../lib/shipping";

/** GET /api/frete?cep=01001000&pecas=1 → opções de envio da SuperFrete. Com sentido=entrada, cota do CEP até o D Novo (quem vende). */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const options = await quoteShipping(params.get("cep") ?? "", Number(params.get("pecas") ?? 1), params.get("sentido") === "entrada" ? "entrada" : "saida");
    return Response.json({ options });
  } catch (error) {
    const message = error instanceof ShippingError ? error.message : "Não foi possível calcular o frete agora.";
    const detail = error instanceof ShippingError ? error.detail : undefined;
    return Response.json({ error: message, ...(detail ? { superfrete: detail } : {}) }, { status: 400 });
  }
}
