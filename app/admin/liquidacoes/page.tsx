import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { formatBrlInput } from "../../../lib/money";
import { commercial } from "../../../lib/workflow";
import type { Clearance } from "../../../lib/clearances";
import { brl, share } from "../../../domain/rules";
import { clearanceRequest } from "../../actions";
import { ClearanceList } from "../../liquidacoes/clearance-list";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gestão de liquidações", robots: { index: false, follow: false } };

export default async function AdminClearances({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const operator = await currentUser();
  if (!operator) redirect("/login");
  if (!permitted(operator, "pricing")) notFound();
  const config = await commercial();
  const [candidates, requests, query] = await Promise.all([
    rows<{ id: string; name: string; price: number; floor: number }>(`SELECT id,name,price,floor FROM products p
      WHERE status='available' AND price>1 AND (price>floor OR (mode='consigned' AND owner_id IS NOT NULL))
      AND published_at<=now()-make_interval(days=>$1)
      AND NOT EXISTS (SELECT 1 FROM clearances c WHERE c.product_id=p.id AND c.status IN ('waiting_staff','waiting_owner'))
      ORDER BY published_at ASC LIMIT 40`, [config.clearanceDays]),
    rows<Clearance & { name: string; mode: string; commission_bps: number; cost: number }>(`SELECT c.*,p.name,p.mode,p.commission_bps,p.cost
      FROM clearances c JOIN products p ON p.id=c.product_id ORDER BY c.created_at DESC LIMIT 100`),
    searchParams,
  ]);
  return <div className="wrap page narrow">
    <TextLink href="/admin">Painel administrativo</TextLink>
    <PageTitle title="Liquidações especiais"><p>Peças disponíveis há pelo menos {config.clearanceDays} dias recebem uma sugestão inicial de {config.clearanceDiscountBps / 100}% sobre o preço atual, respeitado o piso. A publicação depende de aprovação comercial.</p></PageTitle>
    <Notice query={query} />
    <h2>Sugestões</h2>
    {candidates.length === 0 ? <Empty>Nenhuma peça atende ao critério de permanência.</Empty> : candidates.map(item => {
      const suggested = Math.max(item.floor, item.price - share(item.price, config.clearanceDiscountBps));
      return (
      <form action={clearanceRequest} className="panel stack" key={item.id}>
        <input type="hidden" name="product" value={item.id} />
        <h3>{item.name}</h3><p>Preço atual {brl(item.price)} · Piso {brl(item.floor)}</p>
        <label>Preço sugerido (R$)<input name="amount" type="text" inputMode="decimal" placeholder="199,90" defaultValue={suggested < item.price ? formatBrlInput(suggested) : undefined} required /></label>
        <label>Justificativa<input name="reason" defaultValue={`Peça disponível há pelo menos ${config.clearanceDays} dias.`} required minLength={4} maxLength={500} /></label>
        <button className="button">Registrar sugestão</button>
      </form>
    ); })}
    <h2>Liquidações registradas</h2>
    <ClearanceList items={requests} operator />
  </div>;
}
