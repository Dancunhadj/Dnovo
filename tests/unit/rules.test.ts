import { describe,expect,it } from "vitest";
import { calculatePrice, share, splitCredits, validateTransition } from "../../domain/rules";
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
});
