import { expect, it } from "vitest";
import { listMeasures, parseMeasures, privateFlaws, publicFlaws } from "../../domain/measures";

const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };

it("medidas são opcionais e só as preenchidas aparecem, sem vazar outros detalhes", () => {
  expect(listMeasures(parseMeasures(form({})))).toEqual([]);
  expect(listMeasures(null)).toEqual([]);
  const details = { ...parseMeasures(form({ measure_fits: "38/40", measure_waist: "72.5" })), defects: "Mancha interna" };
  expect(listMeasures(details)).toEqual([["Veste", "38/40"], ["Cintura", "72,5 cm"]]);
});

it("medida em cm precisa ser número", () => {
  expect(() => parseMeasures(form({ measure_hip: "largo" }))).toThrow("Quadril");
  expect(() => parseMeasures(form({ measure_hip: "0" }))).toThrow("Quadril");
});

it("defeito escrito como registro interno só fica público depois de revisado", () => {
  expect([publicFlaws({ defects: "Mancha interna" }), privateFlaws({ defects: "Mancha interna" })]).toEqual(["", "Mancha interna"]);
  expect([publicFlaws({ defects: "Mancha interna", flaws: "Mancha no forro" }), privateFlaws({ defects: "Mancha interna", flaws: "" })]).toEqual(["Mancha no forro", ""]);
  expect([publicFlaws(null), privateFlaws(null)]).toEqual(["", ""]);
});
