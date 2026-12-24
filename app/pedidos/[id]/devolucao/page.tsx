import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { currentUser } from "../../../../lib/auth";
import { one } from "../../../../lib/db";
import { isPaymentEnabled } from "../../../../lib/payments/mercadopago";
import { availableKinds, purchase, returnPieces } from "../../../../lib/returns";
import { brl, date } from "../../../../domain/rules";
import { EXCHANGE_SHIPPING_CENTS, exchangeUntil, isExchangeable, paidFor, returnKindNames, type ReturnKind } from "../../../../domain/returns";
import { buyerReturn } from "../../../actions";
import { SubmitButton } from "../../../submit-button";
import { Empty, Notice, PageTitle, TextLink } from "../../../ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Solicitar devolução", robots: { index: false, follow: false } };

export default async function ReturnRequest({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [actor, { id }, query] = await Promise.all([currentUser(), params, searchParams]);
  if (!actor) redirect("/login");
  if (!z.uuid().safeParse(id).success) notFound();
  const order = await purchase(id);
  if (!order || order.user_id !== actor.id) notFound();
  if (await one("SELECT 1 FROM buyer_returns WHERE order_id=$1", [id])) redirect("/pedidos/" + id);
  const pieces = await returnPieces(id);
  const kinds = isPaymentEnabled() ? availableKinds(order, pieces) : [];
  const details: Record<ReturnKind, string> = {
    cancel: "O pedido ainda não foi enviado. O valor pago volta inteiro.",
    regret: "Devolução do pedido inteiro. O valor pago volta, com o frete, e o envio é por nossa conta.",
    defect: "As peças são de segunda mão: sinais normais de uso e detalhes informados no anúncio não contam como defeito. Devolução do pedido inteiro. O valor pago volta e o envio é por nossa conta. Conte abaixo qual peça e qual defeito.",
    credit: `Escolha as peças. O valor volta em DNovoCoin, menos ${brl(EXCHANGE_SHIPPING_CENTS)} do envio. Poste até ${date(exchangeUntil(order))}.`,
  };
  const title = kinds[0] === "cancel" ? "Solicitar cancelamento" : "Solicitar devolução";
  return <div className="wrap page"><TextLink href="/conta?aba=devolucao#compras">Minhas compras</TextLink>
    <PageTitle kicker="MINHAS COMPRAS" title={title}><p>Pedido #{id.slice(0, 8)}, de {date(order.created_at)}</p></PageTitle><Notice query={query}/>
    {!kinds.length ? <><Empty>Este pedido não pode ser devolvido pelo site agora. Se precisar de ajuda, escreva para site@dnovo.com.br.</Empty><TextLink href="/devolucoes">Ver as regras de devolução</TextLink></> :
    <form className="panel stack narrow return-form" action={buyerReturn}>
      <input type="hidden" name="id" value={id}/><input type="hidden" name="back" value={`/pedidos/${id}/devolucao`}/><input type="hidden" name="action" value="request"/>
      <fieldset><legend>O que você precisa?</legend>{kinds.map((kind) => <label className="return-option" key={kind}><input type="radio" name="kind" value={kind} required defaultChecked={kinds.length === 1}/><span><strong>{returnKindNames[kind]}</strong><small>{details[kind]}</small></span></label>)}</fieldset>
      {kinds.includes("credit") && <fieldset className="return-pieces"><legend>Quais peças você quer trocar?</legend>{pieces.map((piece) => {
        const allowed = isExchangeable(piece);
        return <label className="return-option" key={piece.product_id}><input type="checkbox" name="items" value={piece.product_id} disabled={!allowed} defaultChecked={allowed && pieces.length === 1}/><span><strong>{piece.name}</strong><small>{allowed ? `Etiqueta ${piece.sku} · vale ${brl(paidFor(order, pieces, [piece]))}` : "Não aceitamos troca de maiôs, biquínis e pijamas."}</small></span></label>;
      })}<p className="muted">Confira se cada peça está sem uso e com a etiqueta SKU, a etiqueta branca que colocamos nela.</p></fieldset>}
      <label>Motivo<textarea name="value" minLength={4} maxLength={1000} required/></label>
      <SubmitButton>{title}</SubmitButton>
      <p className="muted">Veja as <Link className="text-link" href="/devolucoes">regras de trocas e devoluções</Link>.</p>
    </form>}
  </div>;
}
