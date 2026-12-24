"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Truck } from "lucide-react";

type Option = { id: string; name: string; company: string; priceCents: number; minDays: number; maxDays: number };
export const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const days = (o: Option) => {
  if (o.minDays && o.maxDays && o.minDays !== o.maxDays) return `${o.minDays} a ${o.maxDays} dias úteis`;
  const n = o.maxDays || o.minDays;
  return n === 1 ? "1 dia útil" : `${n} dias úteis`;
};
const maskCep = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 8); return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; };

export function useQuote(pieces: number, inbound = false) {
  const [options, setOptions] = useState<Option[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const last = useRef("");
  const run = useCallback(async (cep: string) => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) { setError("Informe um CEP válido."); setOptions(null); return; }
    last.current = digits;
    setLoading(true); setError("");
    try {
      const res = await fetch(`/api/frete?cep=${digits}&pecas=${pieces}${inbound ? "&sentido=entrada" : ""}`);
      const data = await res.json();
      if (last.current !== digits) return;
      if (!res.ok) { setOptions(null); setError(data.error ?? "Não foi possível calcular o frete."); }
      else setOptions(data.options);
    } catch { setOptions(null); setError("Não foi possível calcular o frete agora."); }
    finally { if (last.current === digits) setLoading(false); }
  }, [pieces, inbound]);
  return { options, error, loading, run };
}

/** Campo "Calcule o frete" da página do produto. */
export function ShippingCalculator({ pieces = 1 }: { pieces?: number }) {
  const [cep, setCep] = useState("");
  const { options, error, loading, run } = useQuote(pieces);
  return (
    <div className="shipping-calc">
      <form className="shipping-calc-form" onSubmit={(e) => { e.preventDefault(); run(cep); }}>
        <label htmlFor="calc-cep"><Truck size={16} aria-hidden="true" /> Calcule o frete</label>
        <div className="shipping-calc-row">
          <input id="calc-cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" value={cep} onChange={(e) => setCep(maskCep(e.target.value))} />
          <button className="button" disabled={loading}>{loading ? "Calculando…" : "Calcular"}</button>
        </div>
        <a className="shipping-calc-help" href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noreferrer">Não sei meu CEP</a>
      </form>
      {error && <p className="shipping-calc-error" role="alert">{error}</p>}
      {options && options.length > 0 && (<ul className="shipping-options" aria-live="polite">{options.map((o) => (
            <li key={o.id}><span><strong>{o.name}</strong>{o.company && <small> · {o.company}</small>}<br /><small>{days(o)}</small></span><strong>{money(o.priceCents)}</strong></li>
          ))}</ul>)}
    </div>
  );
}

/** Lista de transportadoras para escolher, com preço e prazo. */
export function ShippingChoice({ options, error, loading, selected, onSelect, after }: { options: Option[] | null; error: string; loading: boolean; selected: string; onSelect: (id: string) => void; after?: (chosen: Option) => ReactNode }) {
  const chosen = options?.find((o) => o.id === selected) ?? options?.[0];
  return (
    <fieldset className="shipping-choice">
      <legend>Transportadora</legend>
      {loading && <p className="muted">Calculando frete…</p>}
      {!loading && error && <p className="shipping-calc-error" role="alert">{error}</p>}
      {!loading && options && options.length > 0 && <ul className="shipping-options">{options.map((o) => (
        <li key={o.id}><label><input type="radio" name="shipping_service" value={o.id} checked={chosen?.id === o.id} onChange={() => onSelect(o.id)} required /><span><strong>{o.name}</strong>{o.company && <small> · {o.company}</small>}<br /><small>{days(o)}</small></span><strong>{money(o.priceCents)}</strong></label></li>
      ))}</ul>}
      {!loading && chosen && after?.(chosen)}
    </fieldset>
  );
}

/** Frete de quem vende: do CEP da pessoa até o D Novo, pago por ela. Com CEP completo, calcula sozinho. Com labelledBy, o título e o texto ficam na página. */
export function SellerShippingCalculator({ initialCep = "", choosePieces = false, labelledBy }: { initialCep?: string; choosePieces?: boolean; labelledBy?: string }) {
  const [cep, setCep] = useState(maskCep(initialCep));
  const [pieces, setPieces] = useState(1);
  const { options, error, loading, run } = useQuote(pieces, true);
  const complete = cep.replace(/\D/g, "").length === 8;
  useEffect(() => { if (complete) run(cep); }, [cep, complete, run]);
  return (
    <section className="shipping-calc seller-shipping" aria-labelledby={labelledBy ?? "seller-shipping-title"}>
      {!labelledBy && <>
        <h3 id="seller-shipping-title">Quanto custa enviar até o D Novo?</h3>
        <p>O envio da peça até o D Novo é por conta de quem vende. Veja uma estimativa a partir do seu CEP.</p>
      </>}
      <form className="shipping-calc-form" onSubmit={(e) => { e.preventDefault(); run(cep); }}>
        <label htmlFor="seller-cep"><Truck size={16} aria-hidden="true" /> Seu CEP</label>
        <div className="shipping-calc-row">
          <input id="seller-cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" value={cep} onChange={(e) => setCep(maskCep(e.target.value))} />
          <button className="button" disabled={loading}>{loading ? "Calculando…" : "Calcular"}</button>
        </div>
        {choosePieces && <><label htmlFor="seller-pieces">Quantas peças?</label><select id="seller-pieces" value={pieces} onChange={(e) => setPieces(Number(e.target.value))}>{Array.from({ length: 20 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></>}
      </form>
      {error && <p className="shipping-calc-error" role="alert">{error}</p>}
      {complete && !error && options && options.length > 0 && <>
        <ul className="shipping-options" aria-live="polite">{options.map((o) => (
          <li key={o.id}><span><strong>{o.name}</strong>{o.company && <small> · {o.company}</small>}<br /><small>{days(o)}</small></span><strong>{money(o.priceCents)}</strong></li>
        ))}</ul>
        <p className="muted">Estimativa com caixa de 20 x 30 x 35 cm e até 1 kg, para até 5 peças por caixa. Com a proposta aceita, você paga o frete aqui no site e imprime a etiqueta.</p>
      </>}
    </section>
  );
}

/** CEP + escolha da forma de envio no checkout. Recalcula ao digitar o CEP completo. */
export function CheckoutShipping({ pieces, initialCep, subtotalCents }: { pieces: number; initialCep: string; subtotalCents: number }) {
  const [cep, setCep] = useState(maskCep(initialCep));
  const [selected, setSelected] = useState("");
  const { options, error, loading, run } = useQuote(pieces);
  useEffect(() => { if (pieces > 0 && cep.replace(/\D/g, "").length === 8) run(cep); }, [cep, run, pieces]);
  const chosen = options?.find((o) => o.id === selected) ?? options?.[0];
  return (
    <>
      <label>CEP<input name="postal" autoComplete="postal-code" required pattern="[0-9]{5}-?[0-9]{3}" inputMode="numeric" value={cep} onChange={(e) => setCep(maskCep(e.target.value))} /></label>
      <fieldset className="span-2 shipping-choice">
        <legend>Forma de envio</legend>
        {pieces === 0 && <p className="shipping-free">Frete grátis (promoção) para as peças do carrinho.</p>}
        {loading && <p className="muted">Calculando frete…</p>}
        {!loading && error && <p className="shipping-calc-error" role="alert">{error}</p>}
        {pieces > 0 && !loading && !error && !options && <p className="muted">Informe o CEP para ver as opções de envio.</p>}
        {!loading && options && options.length > 0 && <ul className="shipping-options">{options.map((o) => (
          <li key={o.id}><label><input type="radio" name="shipping_service" value={o.id} checked={chosen?.id === o.id} onChange={() => setSelected(o.id)} required /><span><strong>{o.name}</strong>{o.company && <small> · {o.company}</small>}<br /><small>{days(o)}</small></span><strong>{money(o.priceCents)}</strong></label></li>
        ))}</ul>}
        {chosen && <p className="shipping-total">Total com frete: <strong>{money(subtotalCents + chosen.priceCents)}</strong></p>}
      </fieldset>
    </>
  );
}
