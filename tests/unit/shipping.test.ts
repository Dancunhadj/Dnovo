import { afterEach, describe, expect, it, vi } from "vitest";
import { boxesFor, formatDays, parseQuotes, quoteShipping } from "../../lib/shipping";

describe("parseQuotes (SuperFrete)", () => {
  it("ignora serviços com erro e ordena por preço", () => {
    const options = parseQuotes([
      { id: 1, name: "PAC", price: 18.61, delivery_time: 5, delivery_range: { min: 4, max: 5 }, company: { name: "Correios" }, has_error: false },
      { id: 2, name: "SEDEX", price: 10.77, delivery_time: 1, delivery_range: { min: 1, max: 1 }, company: { name: "Correios" }, has_error: false },
      { id: 3, name: "Jadlog", error: "Serviço indisponível para o trecho", company: { name: "Jadlog" } },
    ]);
    expect(options.map((o) => o.name)).toEqual(["SEDEX", "PAC"]);
    expect(options[0]).toMatchObject({ id: "2", priceCents: 1077, company: "Correios" });
    expect(formatDays(options[0])).toBe("1 dia útil");
    expect(formatDays(options[1])).toBe("4 a 5 dias úteis");
  });
  it("aceita resposta inválida", () => {
    expect(parseQuotes(null)).toEqual([]);
    expect(parseQuotes({ message: "x" })).toEqual([]);
  });
});

describe("boxesFor", () => {
  it("leva até 5 peças por caixa", () => {
    expect([1, 5, 6, 10, 11].map(boxesFor)).toEqual([1, 1, 2, 2, 3]);
  });
});

describe("quoteShipping", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("inverte origem e destino no frete de quem vende", async () => {
    vi.stubEnv("SUPERFRETE_TOKEN", "teste");
    vi.stubEnv("SUPERFRETE_CEP_ORIGEM", "01001000");
    const sent: { from: unknown; to: unknown }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return Response.json([{ id: 1, name: "PAC", price: 20, delivery_time: 5 }]);
    });
    await quoteShipping("30130-010", 1);
    await quoteShipping("30130-010", 1, "entrada");
    expect(sent[0]).toMatchObject({ from: { postal_code: "01001000" }, to: { postal_code: "30130010" } });
    expect(sent[1]).toMatchObject({ from: { postal_code: "30130010" }, to: { postal_code: "01001000" } });
  });
});
