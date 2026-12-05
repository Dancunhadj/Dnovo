import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "../../lib/auth";
import { rows } from "../../lib/db";
import { brl } from "../../domain/rules";
import { balances } from "../../lib/workflow";
import type { Withdrawal } from "../../lib/withdrawals";
import { withdrawalRequest } from "../actions";
import { Notice, PageTitle, TextLink } from "../ui";
import { WithdrawalList } from "./withdrawal-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meus saques", robots: { index: false, follow: false } };

export default async function Withdrawals({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [wallet, requests, query] = await Promise.all([
    balances(user.id),
    rows<Withdrawal>("SELECT * FROM withdrawals WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 100", [user.id]),
    searchParams,
  ]);
  const sandbox = process.env.DNOVO_PAYMENT_SANDBOX === "1";
  if (!sandbox && requests.length === 0) notFound();
  const available = wallet.financial ?? 0;

  return <div className="wrap page narrow">
    <TextLink href="/carteira">Minha carteira</TextLink>
    <PageTitle title="Meus saques"><p>Saldo financeiro disponível de {brl(available)}.</p></PageTitle>
    <Notice query={query} />
    {sandbox && <form action={withdrawalRequest} className="panel stack">
      <h3>Solicitar saque</h3>
      <p>O valor fica reservado enquanto a equipe analisa o pedido. Os pagamentos desta área são simulados.</p>
      <input type="hidden" name="requestKey" value={randomUUID()} />
      <label>Valor em centavos<input name="amount" type="number" min={100} max={Math.min(available, 100000000)} required disabled={available < 100} /></label>
      <button className="button primary" disabled={available < 100}>Solicitar saque</button>
    </form>}
    <WithdrawalList items={requests} />
  </div>;
}
