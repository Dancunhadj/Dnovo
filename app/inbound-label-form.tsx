"use client";
import { useEffect, useState } from "react";
import { buyLabel } from "./actions";
import { ShippingChoice, useQuote } from "./shipping-calculator";
import { SubmitButton } from "./submit-button";

/** Compra da etiqueta: escolhe as peças da caixa e a transportadora, com o frete do CEP da vendedora até o D Novo. */
export function InboundLabelForm({ pieces, postal, max }: { pieces: { id: string; name: string }[]; postal: string; max: number }) {
  const [picked, setPicked] = useState<string[]>(pieces.slice(0, max).map((p) => p.id));
  const { options, error, loading, run } = useQuote(Math.max(1, picked.length), true);
  useEffect(() => { run(postal); }, [postal, run]);
  const toggle = (id: string) => setPicked((now) => now.includes(id) ? now.filter((i) => i !== id) : [...now, id]);
  return (
    <form action={buyLabel} className="panel stack narrow">
      <h3>Comprar etiqueta de envio</h3>
      <p>Você paga o frete até o D Novo, imprime a etiqueta e cola na caixa. Cada etiqueta leva até {max} peças, em uma caixa de até 20 x 30 x 35 cm e 1 kg.</p>
      {pieces.map((p) => <label key={p.id}><input type="checkbox" name="pieces" value={p.id} checked={picked.includes(p.id)} disabled={!picked.includes(p.id) && picked.length >= max} onChange={() => toggle(p.id)} />{p.name}</label>)}
      <ShippingChoice options={options} error={error} loading={loading} />
      <SubmitButton disabled={!picked.length || loading || !options?.length}>Pagar e gerar etiqueta</SubmitButton>
    </form>
  );
}
