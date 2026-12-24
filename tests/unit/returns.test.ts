import { expect, it } from "vitest";
import { deadline, isExchangeable, paidFor, returnKinds } from "../../domain/returns";

const paid_at = "2026-12-01T15:00:00Z";
const delivered_at = "2026-12-05T23:30:00Z"; // 20h30 em São Paulo
const at = (now: string) => returnKinds({ status: "delivered", paid_at, delivered_at }, new Date(now));

it("conta o prazo até o fim do dia em São Paulo, sem contar o dia do início", () => {
  expect(deadline(delivered_at, 7).toISOString()).toBe("2026-12-13T02:59:59.999Z");
  expect(deadline("2026-12-06T01:00:00Z", 7).toISOString()).toBe("2026-12-13T02:59:59.999Z");
});
it("oferece devolução do dinheiro nos 7 dias, depois a troca e só então apenas defeito", () => {
  expect(at("2026-12-12T20:00:00Z")).toEqual(["regret", "defect"]);
  expect(at("2026-12-13T03:00:00Z")).toEqual(["credit", "defect"]);
  expect(at("2027-01-01T03:00:00Z")).toEqual(["defect"]);
  expect(at("2027-04-01T03:00:00Z")).toEqual([]);
  expect(returnKinds({ status: "paid", paid_at })).toEqual(["cancel"]);
  expect(returnKinds({ status: "shipped", paid_at })).toEqual(["regret"]);
  expect(returnKinds({ status: "pending", paid_at })).toEqual([]);
});
it("deixa maiôs, biquínis e pijamas fora da troca", () => {
  for (const name of ["Maiô Lenny", "Biquíni cortininha", "Pijama de seda"]) expect(isExchangeable({ name })).toBe(false);
  expect(isExchangeable({ name: "Peça azul", item: "Moda praia" })).toBe(false);
  expect(isExchangeable({ name: "Saída de praia", item: "Moda praia" })).toBe(true);
  expect(isExchangeable({ name: "Casaco maior", item: "Casacos e jaquetas" })).toBe(true);
});
it("rateia o desconto entre as peças", () => {
  const [a, b] = [{ price: 10000 }, { price: 30000 }];
  expect(paidFor({ subtotal: 40000, discount: 4000 }, [a, b], [a])).toBe(9000);
});
