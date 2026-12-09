/**
 * Converts a Brazilian Real string (e.g. "1.234,56", "1234,56", "100") to integer cents.
 */
export function parseBrlToCents(value: FormDataEntryValue | string | null | undefined): number {
  const raw = String(value ?? "").trim().replace(/R\$\s?/gi, "");
  if (!raw) return 0;
  // If it contains a comma, treat dots as thousand separators and comma as decimal separator.
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

/**
 * Formats integer cents as an editable BRL string (e.g. 123456 -> "1.234,56").
 */
export function formatBrlInput(cents: number | null | undefined): string | undefined {
  if (cents == null || !Number.isFinite(cents)) return undefined;
  return (cents / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
