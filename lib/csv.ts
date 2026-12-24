const cell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Planilha CSV (ponto e vírgula, com BOM para o Excel) a partir das mesmas colunas da tabela. */
export function csvResponse<T>(name: string, columns: [string, (row: T) => string][], list: T[]) {
  const lines = [columns.map(([label]) => label), ...list.map((row) => columns.map(([, value]) => value(row)))];
  return new Response("\uFEFF" + lines.map((line) => line.map(cell).join(";")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
