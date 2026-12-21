import { describe, expect, it } from "vitest";
import { boxesFor, formatDays, parseQuotes } from "../../lib/shipping";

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
