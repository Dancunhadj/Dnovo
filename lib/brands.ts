import sharp from "sharp";
import { database, rows } from "./db";

export const BRAND_LOGO_MAX_BYTES = 2_000_000;

/** Domínios oficiais de marcas comuns em brechó premium, usados para sugerir o logo. */
const knownDomains: Record<string, string> = {
  "alexander mcqueen": "alexandermcqueen.com",
  animale: "animale.com.br",
  arezzo: "arezzo.com.br",
  armani: "armani.com",
  balenciaga: "balenciaga.com",
  balmain: "balmain.com",
  "bottega veneta": "bottegaveneta.com",
  burberry: "burberry.com",
  "calvin klein": "calvinklein.com",
  cartier: "cartier.com",
  celine: "celine.com",
  chanel: "chanel.com",
  chloe: "chloe.com",
  coach: "coach.com",
  diesel: "diesel.com",
  dior: "dior.com",
  "dolce & gabbana": "dolcegabbana.com",
  "dolce gabbana": "dolcegabbana.com",
  farm: "farmrio.com.br",
  fendi: "fendi.com",
  givenchy: "givenchy.com",
  gucci: "gucci.com",
  hermes: "hermes.com",
  "jimmy choo": "jimmychoo.com",
  "kate spade": "katespade.com",
  lacoste: "lacoste.com",
  loewe: "loewe.com",
  "louis vuitton": "louisvuitton.com",
  "marc jacobs": "marcjacobs.com",
  "michael kors": "michaelkors.com",
  miu: "miumiu.com",
  "miu miu": "miumiu.com",
  moschino: "moschino.com",
  osklen: "osklen.com.br",
  prada: "prada.com",
  "ralph lauren": "ralphlauren.com",
  reserva: "usereserva.com",
  "saint laurent": "ysl.com",
  schutz: "schutz.com.br",
  "tommy hilfiger": "tommy.com",
  "tory burch": "toryburch.com",
  valentino: "valentino.com",
  versace: "versace.com",
  ysl: "ysl.com",
  zara: "zara.com",
};

export function normalizeBrand(brand: string) {
  return brand.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Domínio sugerido para buscar o ícone oficial da marca. */
export function suggestedDomain(brand: string) {
  const key = normalizeBrand(brand);
  return knownDomains[key] ?? (key.replace(/&/g, "").replace(/[^a-z0-9]/g, "") || "marca") + ".com";
}

export function isValidDomain(domain: string) {
  return /^(?=.{3,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i.test(domain);
}

/** URL pública do serviço de ícones usado como sugestão (pré-visualização e importação). */
export function suggestionUrl(domain: string) {
  return "https://www.google.com/s2/favicons?" + new URLSearchParams({ domain, sz: "256" }).toString();
}

export function brandInitials(brand: string) {
  const words = brand.replace(/[^\p{L}\p{N}\s&]/gu, " ").split(/\s+/).filter((w) => w && w !== "&");
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function brandLogoUrl(brand: string, version: string | number) {
  return "/api/marcas/logo?" + new URLSearchParams({ marca: brand, v: String(version) }).toString();
}

/** Mapa marca -> versão (timestamp) dos logos cadastrados. */
export async function brandLogoVersions(brands?: string[]) {
  if (brands && !brands.length) return new Map<string, string>();
  const list = await rows<{ brand: string; updated_at: Date | string }>("SELECT brand,updated_at FROM brand_logos");
  const wanted = brands ? new Set(brands) : null;
  return new Map(
    list.filter((l) => !wanted || wanted.has(l.brand)).map((l) => [l.brand, String(new Date(l.updated_at).getTime())]),
  );
}

/** Converte qualquer imagem estática aceita em um WebP quadrado leve, com fundo transparente. */
export async function processBrandLogo(input: Buffer) {
  if (input.length === 0 || input.length > BRAND_LOGO_MAX_BYTES) throw new Error("Envie uma imagem de até 2 MB.");
  try {
    const pipeline = sharp(input, { limitInputPixels: 25_000_000, failOn: "error" });
    const { format, pages } = await pipeline.metadata();
    if (!format || !["jpeg", "png", "webp", "svg", "gif"].includes(format) || (pages ?? 1) > 1) throw new Error("formato");
    const data = await pipeline
      .resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, withoutEnlargement: format !== "svg" })
      .webp({ quality: 90 })
      .toBuffer();
    return { data, mime: "image/webp" };
  } catch {
    throw new Error("Use uma imagem PNG, JPEG, WebP ou SVG válida, de até 2 MB.");
  }
}

/** Baixa o ícone sugerido do domínio oficial da marca. */
export async function fetchSuggestedLogo(domain: string) {
  if (!isValidDomain(domain)) throw new Error("Informe um domínio válido, como gucci.com.");
  let response: Response;
  try {
    response = await fetch(suggestionUrl(domain), { redirect: "follow", signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Error("Não foi possível buscar a sugestão agora. Tente novamente ou envie o arquivo.");
  }
  if (!response.ok) throw new Error("Nenhum ícone encontrado para " + domain + ". Confira o domínio ou envie o arquivo.");
  const buffer = Buffer.from(await response.arrayBuffer());
  const meta = await sharp(buffer).metadata().catch(() => null);
  if (!meta?.width || meta.width < 32) throw new Error("O ícone encontrado para " + domain + " é pequeno demais. Envie o arquivo do logo.");
  return processBrandLogo(buffer);
}

export async function saveBrandLogo(brand: string, logo: { data: Buffer; mime: string }, source: "upload" | "suggestion", userId: string) {
  const db = await database();
  await db.transaction(async (tx) => {
    await tx.query("DELETE FROM brand_logos WHERE brand=$1", [brand]);
    await tx.query("INSERT INTO brand_logos(brand,data,mime,source,updated_by) VALUES($1,$2,$3,$4,$5)", [brand, logo.data, logo.mime, source, userId]);
  });
}

export async function removeBrandLogo(brand: string) {
  await rows("DELETE FROM brand_logos WHERE brand=$1", [brand]);
}
