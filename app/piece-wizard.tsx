"use client";
import { useEffect, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ageGroups, conditions, genders, pieceOrigins } from "../domain/rules";
import type { Catalog } from "../lib/catalog";
import { clothingSizes, shoeSizes } from "../domain/customer";
import { measures } from "../domain/measures";
import { MeasureFields } from "./measure-fields";
import { Upload } from "./upload";

type Step = { id: string; title: string; hint?: string; optional?: boolean; render: () => ReactNode };

const summaryLabels: [string, string][] = [
  ["origin", "Origem"], ["name", "Nome"], ["gender", "Gênero"], ["age_group", "Faixa"], ["category", "Categoria"], ["item", "Item"],
  ["brand", "Marca"], ["size", "Tamanho"], ...measures.map(({ key, label }): [string, string] => [key, label]), ["color", "Cor"], ["material", "Material"], ["condition", "Conservação"],
  ["usage", "Tempo de uso"], ["documents", "Etiquetas e documentos"], ["description", "Descrição"], ["flaws", "Defeitos e sinais de uso"], ["price", "Preço de venda (R$)"], ["retail_price", "Valor no varejo (R$)"], ["cost", "Custo (R$)"],
];
/** As medidas dividem uma única etapa; os outros campos têm a etapa com o próprio nome. */
const stepOf = (key: string) => key.startsWith("measure_") ? "measures" : key;

function Choices({ name, options, value, onPick }: { name: string; options: readonly string[]; value?: string; onPick?: (v: string) => void }) {
  return (
    <div className="wizard-choices" role="radiogroup">
      {options.map((option) => (
        <label className="wizard-choice" key={option}>
          <input type="radio" name={name} value={option} required defaultChecked={value === option} onChange={() => onPick?.(option)} />
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

/**
 * Cadastro de peça em etapas: uma pergunta por tela, com revisão no final. Todos os campos ficam no mesmo formulário.
 * A equipe (staff) escolhe a origem: peça do brechó pede o preço e vai direto para a loja, sem proposta nem comissão.
 */
export function PieceWizard({ action, catalog, staff = false, startHouse = false }: { staff?: boolean; startHouse?: boolean; action: (form: FormData) => Promise<{ error: string } | void>; catalog: Catalog }) {
  const form = useRef<HTMLFormElement>(null);
  const [index, setIndex] = useState(0);
  const [category, setCategory] = useState<string>("");
  const [origin, setOrigin] = useState<string>(startHouse ? pieceOrigins[0] : "");
  const house = staff && origin === pieceOrigins[0];
  const [summary, setSummary] = useState<[string, string, number][]>([]);
  const items = catalog.items[category] ?? [];
  const sizes = category === "Calçados" ? shoeSizes : category === "Roupas" ? clothingSizes : [];

  const allSteps: (Step | false)[] = [
    staff && { id: "origin", title: "De quem é a peça?", hint: "Peça do brechó vai direto para a loja, sem proposta e sem comissão.", render: () => <Choices name="origin" options={pieceOrigins} value={origin} onPick={setOrigin} /> },
    { id: "name", title: "Qual é o nome da peça?", hint: "Ex.: Blazer de linho cru, Bolsa Speedy 30.", render: () => <input name="name" aria-label="Nome da peça" required minLength={2} autoComplete="off" /> },
    { id: "gender", title: "Para qual gênero?", render: () => <Choices name="gender" options={genders} /> },
    { id: "age_group", title: "É adulto ou infantil?", render: () => <Choices name="age_group" options={ageGroups} /> },
    { id: "category", title: "Qual a categoria?", render: () => <Choices name="category" options={catalog.categories} onPick={setCategory} /> },
    { id: "item", title: "E qual o tipo de item?", hint: category ? `Itens de ${category}.` : undefined, render: () => <div key={category}><Choices name="item" options={items} /></div> },
    { id: "brand", title: "Qual a marca?", hint: "Se não souber, escreva “Não sei”.", render: () => <input name="brand" aria-label="Marca" required autoComplete="off" /> },
    { id: "size", title: "Qual o tamanho?", hint: "Use o que está na etiqueta. Se não houver, escreva “Único”.", render: () => <><input name="size" aria-label="Tamanho" required list="wizard-sizes" autoComplete="off" /><datalist id="wizard-sizes">{sizes.map((s) => <option key={s} value={s} />)}</datalist></> },
    { id: "measures", title: "Quais as medidas da peça?", optional: true, hint: "Preencha só as que souber. Meça com a peça esticada sobre uma superfície plana.", render: () => <div className="wizard-measures"><MeasureFields /></div> },
    { id: "color", title: "Qual a cor predominante?", render: () => <input name="color" aria-label="Cor" required autoComplete="off" /> },
    { id: "material", title: "De que material ela é feita?", hint: "Ex.: couro, linho, seda. Se não souber, escreva “Não sei”.", render: () => <input name="material" aria-label="Material" required autoComplete="off" /> },
    { id: "condition", title: "Como está a conservação?", render: () => <Choices name="condition" options={conditions} /> },
    !house && { id: "usage", title: "Há quanto tempo você usa?", optional: true, hint: "Ex.: usei 3 vezes, comprei em 2022.", render: () => <input name="usage" aria-label="Tempo de uso" autoComplete="off" /> },
    { id: "documents", title: "Tem etiquetas, embalagem ou nota?", optional: true, hint: "Conte o que acompanha a peça: dust bag, caixa, certificado, nota fiscal.", render: () => <input name="documents" aria-label="Etiquetas, embalagem e documentos" autoComplete="off" /> },
    { id: "description", title: "Descreva a peça", hint: "Modelagem, caimento, detalhes que valorizam. " + (house ? "É o texto que aparece na loja." : "Quanto mais completo, melhor a proposta."), render: () => <textarea name="description" aria-label="Descrição" required minLength={4} /> },
    { id: "flaws", title: "Algum defeito ou sinal de uso?", optional: true, hint: "Aparece no anúncio, para a compradora saber antes de comprar.", render: () => <textarea name="flaws" aria-label="Defeitos ou sinais de uso" maxLength={1000} /> },
    { id: "photos", title: "Agora, as fotos", hint: "Envie no mínimo 2 fotos: frente e costas. A etiqueta é opcional. Luz natural ajuda muito.", render: () => <Upload /> },
    house && { id: "price", title: "Por quanto vai ser vendida?", hint: "Preço que aparece na loja, em reais.", render: () => <input name="price" aria-label="Preço de venda (R$)" required inputMode="decimal" pattern="[0-9.]*[1-9][0-9.]*(,[0-9]{1,2})?|[0-9.]+,([1-9][0-9]?|0[1-9])" title="Ex.: 350,00" placeholder="350,00" autoComplete="off" /> },
    house && { id: "retail_price", title: "Quanto custa uma nova na loja?", optional: true, hint: "Use o preço real da marca ou de um modelo equivalente. A página da peça mostra quanto a cliente economiza.", render: () => <input name="retail_price" aria-label="Valor no varejo (R$)" inputMode="decimal" pattern="[0-9.]+(,[0-9]{1,2})?" title="Ex.: 1.239,90" placeholder="1.239,90" autoComplete="off" /> },
    house && { id: "cost", title: "Quanto o brechó pagou por ela?", optional: true, hint: "Só a equipe vê. Ajuda a não liquidar abaixo do custo.", render: () => <input name="cost" aria-label="Custo (R$)" inputMode="decimal" pattern="[0-9.]+(,[0-9]{1,2})?" title="Ex.: 120,00" placeholder="120,00" autoComplete="off" /> },
    { id: "review", title: house ? "Confira antes de publicar" : "Confira antes de enviar", hint: house ? undefined : "Agora você envia só os dados e as fotos. Se aceitar a proposta, o envio da peça até o D Novo é por sua conta.", render: () => (
      <dl className="wizard-review">
        {summary.map(([label, value, step]) => (
          <div key={label}><dt>{label}</dt><dd>{value || <span className="muted">Não informado</span>}</dd><button type="button" className="text-link" onClick={() => setIndex(step)}>Editar</button></div>
        ))}
      </dl>
    ) },
  ];
  const steps = allSteps.filter((step): step is Step => Boolean(step));
  const last = steps.length - 1;
  const [sending, startSending] = useTransition();
  const [error, setError] = useState("");
  // Envia sem o reset automático do React: se o servidor recusar, nada do que foi preenchido se perde.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.current || sending || index !== last) return;
    const bad = steps.findIndex((_, i) => i < last && Array.from(sectionOf(i)?.querySelectorAll<HTMLInputElement>("input,select,textarea") ?? []).some((f) => !f.checkValidity()));
    if (bad >= 0) { setIndex(bad); setTimeout(() => validStep(bad), 50); return; }
    const data = new FormData(form.current);
    setError("");
    // Se o servidor recusar, o formulário fica como está (respostas e fotos) e a pessoa volta só à etapa com problema.
    startSending(async () => {
      const result = await action(data);
      if (result?.error) { setError(result.error); if (/foto|imagem/i.test(result.error)) setIndex(steps.findIndex((s) => s.id === "photos")); }
    });
  };
  const current = steps[index];

  const sectionOf = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`);
  const validStep = (i: number) => {
    const fields = Array.from(sectionOf(i)?.querySelectorAll<HTMLInputElement>("input,select,textarea") ?? []);
    const invalid = fields.find((f) => !f.checkValidity());
    if (invalid) { invalid.reportValidity(); return false; }
    return true;
  };
  const goNext = () => {
    if (index >= last || !validStep(index)) return;
    if (index + 1 === last && form.current) {
      const data = new FormData(form.current);
      setSummary(summaryLabels.filter(([key]) => steps.some((s) => s.id === stepOf(key))).map(([key, label]) => [label, String(data.get(key) ?? "").trim(), steps.findIndex((s) => s.id === stepOf(key))]));
    }
    setIndex(index + 1);
  };
  useEffect(() => {
    const field = sectionOf(index)?.querySelector<HTMLElement>("input:checked,input:not([type=file]),textarea");
    field?.focus({ preventScroll: true });
    const top = form.current?.getBoundingClientRect().top ?? 0;
    if (top < 80) form.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [index]);

  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Enter" || index === last) return;
    const target = event.target as HTMLElement;
    if (target.tagName === "TEXTAREA" && !(event.metaKey || event.ctrlKey)) return;
    if (target.tagName === "BUTTON") return;
    event.preventDefault();
    // Na etapa das medidas, Enter passa para o próximo campo; no último, avança.
    if (current.id === "measures") {
      const fields = Array.from(sectionOf(index)?.querySelectorAll<HTMLInputElement>("input") ?? []);
      const following = fields[fields.indexOf(target as HTMLInputElement) + 1];
      if (following) { following.focus(); return; }
    }
    goNext();
  };

  return (
    <form ref={form} className="wizard panel" onKeyDown={onKeyDown} onSubmit={onSubmit}>
      <div className="wizard-progress" aria-hidden="true"><span style={{ width: `${((index + 1) / steps.length) * 100}%` }} /></div>
      <p className="wizard-count">Passo {index + 1} de {steps.length}{current.optional ? " · opcional" : ""}</p>
      {steps.map((step, i) => (
        <section key={step.id} data-step={i} hidden={i !== index} className="wizard-step" aria-labelledby={`wizard-q-${step.id}`}>
          <h2 id={`wizard-q-${step.id}`}>{step.title}</h2>
          {step.hint && <p className="muted">{step.hint}</p>}
          <div className="wizard-field">{step.render()}</div>
        </section>
      ))}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="wizard-actions">
        {index > 0 ? <button type="button" className="button" onClick={() => setIndex(index - 1)}>Voltar</button> : <span />}
        {index < last
          ? <button key="next" type="button" className="button primary" onClick={goNext}>{current.optional ? "Próximo (pode pular)" : "Próximo"}</button>
          : <button key="submit" type="submit" className="button primary" disabled={sending} aria-busy={sending}>{sending ? "Enviando..." : house ? "Publicar na loja" : "Enviar para avaliação"}</button>}
      </div>
      {index < last && <p className="wizard-tip muted">Dica: aperte Enter para avançar.</p>}
    </form>
  );
}
