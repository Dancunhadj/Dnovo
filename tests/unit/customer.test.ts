import { describe, expect, it } from "vitest";
import { ageOn, isValidCpf, parseProfile, ProfileError } from "../../domain/customer";

function form(overrides: Record<string, string | string[]> = {}) {
  const base: Record<string, string | string[]> = {
    phone: "(11) 98765-4321", cpf: "529.982.247-25", sex: "Feminino", birthDate: "1990-05-10",
    postal: "01310-100", street: "Av. Paulista", number: "1000", complement: "", district: "Bela Vista", city: "São Paulo", state: "SP",
    styles: ["Clássico"], brands: ["Chanel", "Gucci", "Prada"], pieces: ["Bolsas"], clothingSize: "M", shoeSize: "37", goal: "Comprar", referral: "Instagram", marketing: "on",
  };
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...overrides })) for (const item of [v].flat()) f.append(k, item);
  return f;
}

describe("ficha do cliente", () => {
  it("valida CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-24")).toBe(false);
  });
  it("calcula idade", () => expect(ageOn("2000-12-20", new Date(2026, 11, 19))).toBe(25));
  it("aceita uma ficha completa", () => {
    const { profile, marketing } = parseProfile(form());
    expect(profile.phone).toBe("11987654321");
    expect(profile.brands).toEqual(["Chanel", "Gucci", "Prada"]);
    expect(marketing).toBe(true);
  });
  it("exige exatamente 3 marcas da lista", () => {
    expect(() => parseProfile(form({ brands: ["Chanel", "Gucci"] }))).toThrow(ProfileError);
    expect(() => parseProfile(form({ brands: ["Chanel", "Gucci", "Zara"] }))).toThrow(ProfileError);
  });
  it("recusa menores de 18 anos", () => expect(() => parseProfile(form({ birthDate: "2015-01-01" }))).toThrow(/18 anos/));
});
