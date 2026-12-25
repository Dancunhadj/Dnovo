import { expect, it } from "vitest";
import { pieceImpact, totalImpact } from "../../domain/impact";

it("estima o impacto pelo peso do item", () => {
  const jeans = pieceImpact("Roupas", "Jeans")!;
  expect(jeans.co2).toBeCloseTo(7.47);
  expect(jeans.water).toBe(300);
  expect(jeans.energy).toBeCloseTo(22.2, 1);
  expect(jeans.waste).toBe(0.5);
  expect(pieceImpact("Roupas", "Item criado no admin")!.waste).toBe(0.3);
});

it("não inventa número para o que os estudos não cobrem", () => {
  expect(pieceImpact("Bolsas", "Clutch / festa")).toBeNull();
  expect(pieceImpact("Acessórios", "Relógios")).toBeNull();
  expect(pieceImpact("Categoria nova")).toBeNull();
});

it("soma o acervo e deixa de fora o que não tem base", () => {
  const total = totalImpact([
    { category: "Roupas", item: "Jeans", quantity: 2 },
    { category: "Roupas", item: "Vestidos", quantity: 1 },
    { category: "Bolsas", item: "Clutch / festa", quantity: 5 },
  ]);
  expect(total.pieces).toBe(3);
  expect(total.waste).toBeCloseTo(1.4);
  expect(total.water).toBeCloseTo(840);
});
