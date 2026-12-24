import { expect, it } from "vitest";
import { pieceImpact } from "../../domain/impact";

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
