import { currentUser, permitted } from "../../../../lib/auth";
import { csvResponse } from "../../../../lib/csv";
import { customerColumns, listCustomers } from "../../../../lib/customers";

export async function GET(request: Request) {
  const actor = await currentUser();
  if (!actor || !permitted(actor, "orders")) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const customers = await listCustomers({ q: params.get("q") ?? "", brand: params.get("marca") ?? "", marketing: params.get("mkt") === "1" });
  return csvResponse("clientes-dnovo", customerColumns, customers);
}
