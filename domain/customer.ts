import { z } from "zod";

/** Ficha do cliente: listas de opções e validação compartilhadas entre cadastro, "Meus dados" e admin. */
export const customerSexes = ["Feminino", "Masculino", "Não binário", "Prefiro não informar"] as const;
export const customerStyles = ["Clássico", "Minimalista", "Romântico", "Boho", "Casual chic", "Esportivo", "Rock", "Vintage", "Streetwear", "Fashionista", "Elegante / social", "Alternativo"] as const;
export const premiumBrands = [
  "Chanel", "Louis Vuitton", "Hermès", "Gucci", "Prada", "Dior", "Saint Laurent", "Balenciaga", "Fendi", "Bottega Veneta",
  "Celine", "Valentino", "Givenchy", "Burberry", "Miu Miu", "Loewe", "Versace", "Dolce & Gabbana", "Christian Louboutin", "Max Mara",
] as const;
export const interestPieces = ["Bolsas", "Roupas", "Calçados", "Acessórios", "Joias e relógios", "Óculos", "Peças infantis"] as const;
export const clothingSizes = ["PP", "P", "M", "G", "GG", "XG", "Plus size"] as const;
export const shoeSizes = ["33", "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"] as const;
export const customerGoals = ["Comprar", "Vender", "Comprar e vender"] as const;
export const referralSources = ["Instagram", "Indicação de amigo(a)", "Google", "Evento ou feira", "TikTok", "Outro"] as const;
export const brazilianStates = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","SC","SP","SE","TO"] as const;

export type CustomerProfile = {
  phone: string; cpf: string; sex: string; birthDate: string;
  postal: string; street: string; number: string; complement: string; district: string; city: string; state: string;
  styles: string[]; brands: string[]; pieces: string[];
  clothingSize: string; shoeSize: string; goal: string; referral: string;
  whatsappOptIn: boolean;
};

export function isValidCpf(value: string) {
  const d = value.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return (rest === 10 ? 0 : rest) === Number(d[len]);
  };
  return check(9) && check(10);
}

export function ageOn(birthDate: string, today = new Date()) {
  const [y, m, d] = birthDate.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

const t = (max = 120) => z.string().trim().max(max);
const oneOf = <T extends readonly string[]>(list: T) => z.string().refine((v) => (list as readonly string[]).includes(v));
const someOf = <T extends readonly string[]>(list: T, min: number, max: number) => z.array(oneOf(list)).min(min).max(max).transform((v) => [...new Set(v)]);

export class ProfileError extends Error {}

/** Lê e valida a ficha a partir de um FormData. Lança ProfileError com mensagem amigável. */
export function parseProfile(form: FormData): { profile: CustomerProfile; marketing: boolean } {
  const get = (k: string) => String(form.get(k) ?? "");
  const all = (k: string) => form.getAll(k).map(String);
  const phone = get("phone").replace(/\D/g, "");
  if (phone.length < 10 || phone.length > 11) throw new ProfileError("Informe um telefone com DDD.");
  const cpf = get("cpf").replace(/\D/g, "");
  if (!isValidCpf(cpf)) throw new ProfileError("Informe um CPF válido.");
  const birthDate = get("birthDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(Date.parse(birthDate))) throw new ProfileError("Informe sua data de nascimento.");
  const age = ageOn(birthDate);
  if (age < 18 || age > 110) throw new ProfileError("O cadastro é permitido a partir de 18 anos.");
  const postal = get("postal").replace(/\D/g, "");
  if (postal.length !== 8) throw new ProfileError("Informe um CEP válido.");
  const brands = all("brands");
  if (brands.length !== 3) throw new ProfileError("Escolha exatamente 3 marcas preferidas.");
  if (!all("styles").length) throw new ProfileError("Escolha pelo menos um estilo.");
  if (!all("pieces").length) throw new ProfileError("Escolha pelo menos um tipo de peça de interesse.");
  const parsed = z.object({
    sex: oneOf(customerSexes), street: t().min(2), number: t(20).min(1), complement: t(), district: t().min(2), city: t(80).min(2), state: oneOf(brazilianStates),
    styles: someOf(customerStyles, 1, 3), brands: someOf(premiumBrands, 3, 3), pieces: someOf(interestPieces, 1, interestPieces.length),
    clothingSize: oneOf(clothingSizes).or(z.literal("")), shoeSize: oneOf(shoeSizes).or(z.literal("")),
    goal: oneOf(customerGoals), referral: oneOf(referralSources).or(z.literal("")),
  }).safeParse({
    sex: get("sex"), street: get("street"), number: get("number"), complement: get("complement"), district: get("district"), city: get("city"), state: get("state"),
    styles: all("styles"), brands, pieces: all("pieces"), clothingSize: get("clothingSize"), shoeSize: get("shoeSize"), goal: get("goal"), referral: get("referral"),
  });
  if (!parsed.success) throw new ProfileError("Confira os campos da sua ficha: endereço, estilos (até 3), marcas e preferências.");
  return {
    profile: { ...parsed.data, phone, cpf, birthDate, postal, whatsappOptIn: form.get("whatsappOptIn") === "on" },
    marketing: form.get("marketing") === "on",
  };
}

export function readProfile(raw: unknown): Partial<CustomerProfile> {
  if (!raw) return {};
  if (typeof raw === "string") { try { return JSON.parse(raw); } catch { return {}; } }
  return raw as Partial<CustomerProfile>;
}

export const formatPhone = (p = "") => p.length === 11 ? `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}` : p.length === 10 ? `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}` : p;
export const formatCpf = (c = "") => c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : c;
export const formatPostal = (c = "") => c.length === 8 ? `${c.slice(0, 5)}-${c.slice(5)}` : c;
