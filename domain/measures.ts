/** Medidas opcionais da peça, perguntadas juntas logo depois do tamanho. Ficam em submissions.details. */
export const measures = [
  { key: "measure_fits", label: "Número que a peça veste", short: "Veste", unit: "", placeholder: "Ex.: 38/40" },
  { key: "measure_shoulder", label: "Ombro (cm)", short: "Ombro", unit: " cm", placeholder: "Ex.: 40" },
  { key: "measure_bust", label: "Busto (cm)", short: "Busto", unit: " cm", placeholder: "Ex.: 88" },
  { key: "measure_waist", label: "Cintura (cm)", short: "Cintura", unit: " cm", placeholder: "Ex.: 72" },
  { key: "measure_hip", label: "Quadril (cm)", short: "Quadril", unit: " cm", placeholder: "Ex.: 98" },
  { key: "measure_length", label: "Comprimento (cm)", short: "Comprimento", unit: " cm", placeholder: "Ex.: 65,5" },
] as const;
export const CM_PATTERN = "[0-9]{1,3}([.,][0-9]{1,2})?";

/** Lê as medidas do formulário. Vazio é aceito; medida em cm precisa ser um número. */
export function parseMeasures(form: FormData): Record<string, string> {
  return Object.fromEntries(measures.map(({ key, label, unit }) => {
    const value = String(form.get(key) ?? "").trim();
    if (value && unit && (!new RegExp(`^${CM_PATTERN}$`).test(value) || Number(value.replace(",", ".")) <= 0))
      throw new Error(`Confira a medida ${label}: use só números, como 72 ou 72,5.`);
    if (value.length > 20) throw new Error(`${label}: use no máximo 20 caracteres.`);
    return [key, unit ? value.replace(".", ",") : value];
  }));
}

/** Só as medidas preenchidas, prontas para exibir. Nunca devolve os outros detalhes do cadastro (defeitos, uso). */
export function listMeasures(details?: Record<string, unknown> | null): [string, string][] {
  return measures.flatMap(({ key, short, unit }): [string, string][] => {
    const value = details?.[key];
    return typeof value === "string" && value ? [[short, value + unit]] : [];
  });
}
