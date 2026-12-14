/**
 * Converts a Brazilian Real string (e.g. "1.234,56", "1234,56", "100") to integer cents.
 */
export function parseBrlToCents(value: FormDataEntryValue | string | null | undefined): number {
  const raw = String(value ?? "").trim().replace(/R\$\s?/gi, "");
  if (!raw) return 0;
  let normalized: string;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, "");
  } else {
    normalized = raw;
  }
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

/**
 * Converts a percentage string (e.g. "15", "15,5", "15.5", "15%") to integer basis points (1% = 100 bps).
 */
export function parsePercentToBps(value: FormDataEntryValue | string | number | null | undefined): number {
  const raw = String(value ?? "").trim().replace(/%/g, "").replace(/\s+/g, "");
  if (!raw) return Number.NaN;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return Number.NaN;
  return Math.round(parsed * 100);
}

/**
 * Formats basis points as a clean pt-BR percentage string without "%" (e.g. 7000 -> "70", 1250 -> "12,5").
 */
export function formatBpsPercent(bps: number | null | undefined): string {
  if (bps == null || !Number.isFinite(bps)) return "0";
  const pct = bps / 100;
  return pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
