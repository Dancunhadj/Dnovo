import { redirect } from "next/navigation";
import { currentUser } from "../../lib/auth";
import { rows } from "../../lib/db";
import type { Clearance } from "../../lib/clearances";
import { Notice, PageTitle, TextLink } from "../ui";
import { ClearanceList } from "./clearance-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autorizações de liquidação", robots: { index: false, follow: false } };

export default async function OwnerClearances({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  const [items, query] = await Promise.all([
    rows<Clearance & { name: string; mode: string; commission_bps: number }>(`SELECT c.*,p.name,p.mode,p.commission_bps
      FROM clearances c JOIN products p ON p.id=c.product_id WHERE c.owner_id=$1 AND c.owner_required ORDER BY c.created_at DESC LIMIT 100`, [actor.id]),
    searchParams,
  ]);
  return <div className="wrap page narrow">
    <TextLink href="/conta">Minha conta</TextLink>
    <PageTitle title="Autorizações de liquidação"><p>Revise propostas de preço abaixo do piso acordado na consignação.</p></PageTitle>
    <Notice query={query} />
    <ClearanceList items={items} />
  </div>;
}
