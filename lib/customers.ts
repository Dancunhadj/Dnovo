import { rows } from "./db";
import { ageOn, formatCpf, formatPhone, formatPostal, readProfile } from "../domain/customer";

export type CustomerRow = { id: string; name: string; email: string; created_at: string; marketing_opt_in: boolean | number; profile: unknown };

/** Clientes com ficha, filtrados por busca (nome/e-mail), marca preferida e aceite de e-mail marketing. */
export async function listCustomers({ q = "", brand = "", marketing = false }: { q?: string; brand?: string; marketing?: boolean }) {
  const list = await rows<CustomerRow>(
    "SELECT id,name,email,created_at,marketing_opt_in,profile FROM users WHERE role='cliente' AND ($1='' OR name ILIKE '%'||$1||'%' OR email ILIKE '%'||$1||'%') AND (NOT $2::boolean OR marketing_opt_in) ORDER BY created_at DESC LIMIT 2000",
    [q.slice(0, 100), marketing],
  );
  return list.map((c) => ({ ...c, data: readProfile(c.profile) })).filter((c) => !brand || c.data.brands?.includes(brand));
}

export const customerColumns: [string, (c: Awaited<ReturnType<typeof listCustomers>>[number]) => string][] = [
  ["Nome", (c) => c.name],
  ["E-mail", (c) => c.email],
  ["Telefone", (c) => formatPhone(c.data.phone)],
  ["CPF", (c) => formatCpf(c.data.cpf)],
  ["Sexo", (c) => c.data.sex ?? ""],
  ["Nascimento", (c) => c.data.birthDate ? c.data.birthDate.split("-").reverse().join("/") : ""],
  ["Idade", (c) => c.data.birthDate ? String(ageOn(c.data.birthDate)) : ""],
  ["Endereço", (c) => [c.data.street, c.data.number, c.data.complement].filter(Boolean).join(", ")],
  ["Bairro", (c) => c.data.district ?? ""],
  ["Cidade", (c) => c.data.city ?? ""],
  ["UF", (c) => c.data.state ?? ""],
  ["CEP", (c) => formatPostal(c.data.postal)],
  ["Estilo", (c) => (c.data.styles ?? []).join(", ")],
  ["Marcas preferidas", (c) => (c.data.brands ?? []).join(", ")],
  ["Peças de interesse", (c) => (c.data.pieces ?? []).join(", ")],
  ["Tam. roupa", (c) => c.data.clothingSize ?? ""],
  ["Calçado", (c) => c.data.shoeSize ?? ""],
  ["Quer", (c) => c.data.goal ?? ""],
  ["Como conheceu", (c) => c.data.referral ?? ""],
  ["E-mail mkt", (c) => (c.marketing_opt_in ? "Sim" : "Não")],
  ["WhatsApp", (c) => (c.data.whatsappOptIn ? "Sim" : "Não")],
  ["Cadastro", (c) => new Date(c.created_at).toLocaleDateString("pt-BR")],
];
