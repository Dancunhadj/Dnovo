import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import type { Withdrawal } from "../../../lib/withdrawals";
import { Notice, PageTitle, TextLink } from "../../ui";
import { WithdrawalList } from "../../saques/withdrawal-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gestão de saques", robots: { index: false, follow: false } };

export default async function AdminWithdrawals({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const operator = await currentUser();
  if (!operator) redirect("/login");
  if (!permitted(operator, "finance")) notFound();

  const [requests, query] = await Promise.all([
    rows<Withdrawal & { name: string }>(`SELECT w.*,u.name FROM withdrawals w JOIN users u ON u.id=w.customer_id
      ORDER BY (w.status IN ('requested','validating','approved','processing')) DESC, w.created_at DESC LIMIT 100`),
    searchParams,
  ]);
  return <div className="wrap page narrow">
    <TextLink href="/admin">Painel administrativo</TextLink>
    <PageTitle title="Gestão de saques"><p>Fila de validação e processamento de solicitações em sandbox.</p></PageTitle>
    <Notice query={query} />
    <WithdrawalList items={requests} operator />
  </div>;
}
