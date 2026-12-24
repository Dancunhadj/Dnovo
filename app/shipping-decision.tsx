"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buyLabel, registerInbound } from "./actions";
import { DropOffPoints } from "./drop-off-points";
import { SellerShippingCalculator, ShippingChoice, money, useQuote } from "./shipping-calculator";
import { SubmitButton } from "./submit-button";

type Way = "partner" | "own";

/**
 * Depois do valor aprovado: simula o frete e escolhe entre o parceiro SuperFrete (transportadora, onde postar, pagamento e etiqueta)
 * e o envio por conta própria (endereço e rastreamento). `ready` é false quando falta algo na ficha para emitir a etiqueta.
 */
export function ShippingDecision({ pieces, postal, max, ready, canBuy, balanceCents, staff, address }: { pieces: { id: string; name: string }[]; postal: string; max: number; ready: boolean; canBuy: boolean; balanceCents: number | null; staff: boolean; address: string }) {
  const [picked, setPicked] = useState<string[]>(pieces.slice(0, max).map((p) => p.id));
  const [service, setService] = useState("");
  const [way, setWay] = useState<Way | "">("");
  const { options, error, loading, run } = useQuote(Math.max(1, picked.length), true);
  useEffect(() => { if (postal.length === 8) run(postal); }, [postal, run]);
  const toggle = (id: string) => setPicked((now) => now.includes(id) ? now.filter((i) => i !== id) : [...now, id]);
  const chosenPieces = picked.map((id) => <input key={id} type="hidden" name="pieces" value={id} />);
  const tooMany = picked.length > max;
  const cheapest = options?.[0];
  const chosen = options?.find((o) => o.id === service) ?? cheapest;
  // Sem saldo no SuperFrete a pessoa paga normalmente, e a etiqueta sai depois da recarga.
  const later = Boolean(chosen && balanceCents !== null && chosen.priceCents > balanceCents);
  const ways: [Way, string, string][] = [
    ...(canBuy ? [["partner", "Com nosso parceiro SuperFrete", cheapest ? `A partir de ${money(cheapest.priceCents)}. Você paga aqui e imprime a etiqueta.` : loading ? "Calculando frete…" : "Você paga aqui e imprime a etiqueta."] as [Way, string, string]] : []),
    ["own", "Por conta própria", "Você contrata a transportadora e informa o rastreamento."],
  ];
  return (
    <section className="panel stack narrow shipping-decision">
      <h2>Como você quer enviar?</h2>
      <fieldset className="shipping-choice">
        <legend>Peças que vão na caixa</legend>
        {pieces.map((p) => <label key={p.id}><input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />{p.name}</label>)}
      </fieldset>
      <fieldset className="shipping-choice">
        <legend>Envio</legend>
        <ul className="shipping-options">{ways.map(([id, title, hint]) => (
          <li key={id}><label><input type="radio" name="way" checked={way === id} onChange={() => setWay(id)} /><span><strong>{title}</strong><br /><small>{hint}</small></span></label></li>
        ))}</ul>
      </fieldset>
      {!picked.length && <p className="shipping-calc-error" role="alert">Escolha pelo menos uma peça.</p>}
      {way === "partner" && (!ready
        ? <><p className="notice"><span>Para comprar a etiqueta, complete nome e sobrenome, telefone e endereço.</span> <Link className="text-link" href="/meus-dados">Completar meus dados</Link></p><SellerShippingCalculator initialCep={postal} choosePieces /></>
        : tooMany ? <p className="shipping-calc-error" role="alert">Cada etiqueta leva até {max} peças. Desmarque algumas e compre outra etiqueta para elas depois.</p>
        : <form action={buyLabel} className="stack">
          {chosenPieces}
          <ShippingChoice options={options} error={error} loading={loading} selected={service} onSelect={setService} after={(o) => <DropOffPoints postal={postal} company={o.company} />} />
          <p className="muted">Use uma caixa de até 20 x 30 x 35 cm e 1 kg. {later ? "Depois do pagamento, nossa equipe prepara a etiqueta e avisamos por e-mail quando estiver pronta para imprimir." : "A etiqueta é liberada para impressão quando o pagamento for confirmado."}</p>
          {later && staff && !loading && <p className="notice">Equipe: a carteira do SuperFrete não cobre esta etiqueta. O pagamento funciona, e a etiqueta sai depois da recarga.</p>}
          <SubmitButton disabled={!picked.length || loading || !options?.length}>Ir para o pagamento</SubmitButton>
        </form>)}
      {way === "own" && <form action={registerInbound} className="stack">
        {chosenPieces}
        <p>Envie para: <strong>{address || "Endereço de recebimento pendente de configuração."}</strong></p>
        <p className="muted">O frete é pago por você na transportadora. Depois de postar, registre o rastreamento.</p>
        <div className="fields"><label>Transportadora<input name="carrier" required maxLength={100} /></label><label>Código de rastreamento<input name="tracking" minLength={4} maxLength={70} required /></label></div>
        <SubmitButton disabled={!picked.length}>Registrar envio</SubmitButton>
      </form>}
    </section>
  );
}
