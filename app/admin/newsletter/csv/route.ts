import { currentUser, permitted } from "../../../../lib/auth";
import { csvResponse } from "../../../../lib/csv";
import { listSubscribers, subscriberColumns } from "../../../../lib/newsletter";

export async function GET(request: Request) {
  const actor = await currentUser();
  if (!actor || !permitted(actor, "orders")) return new Response(null, { status: 404 });
  return csvResponse("newsletter-dnovo", subscriberColumns, await listSubscribers(new URL(request.url).searchParams.get("q") ?? ""));
}
