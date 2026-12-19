import { currentUser, permitted } from "../../../../lib/auth";
import { customerColumns, listCustomers } from "../../../../lib/customers";

const cell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(request: Request) {
  const actor = await currentUser();
  if (!actor || !permitted(actor, "orders")) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const customers = await listCustomers({ q: params.get("q") ?? "", brand: params.get("marca") ?? "", marketing: params.get("mkt") === "1" });
  const lines = [customerColumns.map(([label]) => label), ...customers.map((c) => customerColumns.map(([, value]) => value(c)))];
  const body = "\uFEFF" + lines.map((line) => line.map(cell).join(";")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-dnovo-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
