import { describe,expect,it } from "vitest";
import {
  calculateCoinPriceCents,
  calculateOrderCashback,
  calculatePieceCoins,
  calculatePrice,
  calculateProposalValues,
  centsToCoins,
  describeDepreciationCurve,
  dnovoCoinFromPrice,
  formatCoins,
  share,
  splitCredits,
  statusNames,
  validateTransition,
} from "../../domain/rules";
import { formatBpsPercent, formatBrlInput, parseBrlToCents, parsePercentToBps } from "../../lib/money";
describe("regras de negócio",()=>{
 it("aplica a curva sobre o preço inicial e respeita o piso",()=>{
  const curve=[0,500,1000,1500,2000,2500];
  expect(calculatePrice(100000,72000,30,curve)).toBe(100000);
  expect(calculatePrice(100000,72000,31,curve)).toBe(95000);
  expect(calculatePrice(100000,72000,91,curve)).toBe(85000);
  expect(calculatePrice(100000,78000,181,curve)).toBe(78000);
 });
 it("mantém percentuais em consignação e conserva os centavos",()=>{
  expect(90000-share(90000,4000)).toBe(54000);
  expect(75000-share(75000,4000)).toBe(45000);
  expect(99999-share(99999,4000)).toBe(59999);
 });
 it("limita bônus a 30% e impede que créditos superem o subtotal",()=>{
  expect(splitCredits(10001,{promo:4000,principal:6000,financial:2000},3000)).toEqual({promo:3000,principal:6000,financial:1001});
 });
 it("exige aceite e inspeção antes de publicação",()=>{
  expect(()=>validateTransition("SUBMITTED","PUBLISHED")).toThrow();
  expect(()=>validateTransition("RECEIVED","PUBLISHED")).toThrow();
  expect(()=>validateTransition("CONFIRMED","PUBLISHED")).not.toThrow();
 });
 it("traduz ações da linha do tempo e descreve a curva de desconto",()=>{
  expect(statusNames.propose).toBe("Proposta emitida");
  expect(statusNames.publish).toBe("Peça publicada");
  const steps=describeDepreciationCurve([0,500,1000,1500,2000,2500],100000,82000);
  expect(steps[0]).toEqual({period:"0 a 30 dias",discountPercent:0,priceCents:100000});
  expect(steps[2]).toEqual({period:"61 a 90 dias",discountPercent:10,priceCents:90000});
  expect(steps[5]).toEqual({period:"Acima de 180 dias",discountPercent:25,priceCents:82000});
 });
 it("calcula automaticamente preço mínimo (70%) e compra direta (25%) a partir da revenda estimada", () => {
  expect(calculateProposalValues(100000)).toEqual({ floorCents: 70000, directCents: 25000 });
  expect(calculateProposalValues(123456)).toEqual({ floorCents: 86419, directCents: 30864 });
  expect(calculateProposalValues(0)).toEqual({ floorCents: 0, directCents: 0 });
 });
 it("converte entradas em formato BRL para centavos corretamente", () => {
  expect(parseBrlToCents("1.000")).toBe(100000);
  expect(parseBrlToCents("1.000,00")).toBe(100000);
  expect(parseBrlToCents("1000")).toBe(100000);
  expect(parseBrlToCents("1.234,56")).toBe(123456);
  expect(formatBrlInput(70000)).toBe("700,00");
 });
 it("calcula valores em DNovoCoin com desconto configurável e formata moeda e percentuais", () => {
  expect(calculateProposalValues(100000, 6500, 3000)).toEqual({ floorCents: 65000, directCents: 30000 });
  expect(calculateCoinPriceCents(40000, 1000)).toBe(36000);
  expect(centsToCoins(36000, 100)).toBe(360);
  expect(calculatePieceCoins(40000, 100, 1000)).toBe(360);
  expect(formatCoins(360)).toBe("360 DNovoCoin");
  expect(formatCoins(134.91)).toBe("134,91 DNovoCoin");
  expect(dnovoCoinFromPrice(68000, { coinRateCents: 100, coinDiscountBps: 1000 })).toBe("612 DNovoCoin");
  expect(parsePercentToBps("15,5")).toBe(1550);
  expect(parsePercentToBps("70%")).toBe(7000);
  expect(formatBpsPercent(7000)).toBe("70");
  expect(formatBpsPercent(1250)).toBe("12,5");
 });
 it("calcula cashback apenas quando o pedido atinge o valor mínimo configurado", () => {
  const items = [
   { price: 8000, cashback_bps: 1500, cashback_min_amount: 10000 },
   { price: 4000, cashback_bps: null, cashback_min_amount: null },
  ];
  expect(calculateOrderCashback([items[0]], 8000)).toBe(0);
  expect(calculateOrderCashback(items, 12000)).toBe(1200);
  expect(calculateOrderCashback([{ price: 10000, cashback_bps: 1500, cashback_min_amount: 10000 }], 10000)).toBe(1500);
 });
});
