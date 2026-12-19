"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ageGroups, catalogItems, categories, conditions, genders } from "../domain/rules";
import { clothingSizes, premiumBrands, shoeSizes } from "../domain/customer";
import { SubmitButton } from "./submit-button";
import { Upload } from "./upload";

type Step = { id: string; title: string; hint?: string; optional?: boolean; render: () => ReactNode };

const summaryLabels: [string, string][] = [
  ["name", "Nome"], ["gender", "Gênero"], ["age_group", "Faixa"], ["category", "Categoria"], ["item", "Item"],
  ["brand", "Marca"], ["size", "Tamanho"], ["color", "Cor"], ["material", "Material"], ["condition", "Conservação"],
  ["usage", "Tempo de uso"], ["documents", "Etiquetas e documentos"], ["description", "Descrição"], ["defects", "Defeitos"],
];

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

/** Cadastro de peça em etapas: uma pergunta por tela, com revisão no final. Todos os campos ficam no mesmo formulário. */
export function PieceWizard({ action }: { action: (form: FormData) => void | Promise<void> }) {
  const form = useRef<HTMLFormElement>(null);
  const [index, setIndex] = useState(0);
  const [category, setCategory] = useState<string>("");
  const [summary, setSummary] = useState<[string, string, number][]>([]);
  // Escolha única avança sozinha; a última pergunta de escolha (conservação) vem antes das fotos, então nunca pula a revisão.
  const pick = () => { const from = index; setTimeout(() => setIndex((i) => (i === from ? i + 1 : i)), 220); };
  const items = (catalogItems as Record<string, readonly string[]>)[category] ?? [];
  const sizes = category === "Calçados" ? shoeSizes : category === "Roupas" ? clothingSizes : [];

  const steps: Step[] = [
    { id: "name", title: "Qual é o nome da peça?", hint: "Ex.: Blazer de linho cru, Bolsa Speedy 30.", render: () => <input name="name" aria-label="Nome da peça" required minLength={2} autoComplete="off" /> },
    { id: "gender", title: "Para qual gênero?", render: () => <Choices name="gender" options={genders} onPick={pick} /> },
    { id: "age_group", title: "É adulto ou infantil?", render: () => <Choices name="age_group" options={ageGroups} onPick={pick} /> },
    { id: "category", title: "Qual a categoria?", render: () => <Choices name="category" options={categories} onPick={(v) => { setCategory(v); pick(); }} /> },
    { id: "item", title: "E qual o tipo de item?", hint: category ? `Itens de ${category}.` : undefined, render: () => <div key={category}><Choices name="item" options={items} onPick={pick} /></div> },
    { id: "brand", title: "Qual a marca?", hint: "Se não souber, escreva “Não sei”.", render: () => <><input name="brand" aria-label="Marca" required list="wizard-brands" autoComplete="off" /><datalist id="wizard-brands">{premiumBrands.map((b) => <option key={b} value={b} />)}</datalist></> },
    { id: "size", title: "Qual o tamanho?", hint: "Use o que está na etiqueta. Se não houver, escreva “Único”.", render: () => <><input name="size" aria-label="Tamanho" required list="wizard-sizes" autoComplete="off" /><datalist id="wizard-sizes">{sizes.map((s) => <option key={s} value={s} />)}</datalist></> },
    { id: "color", title: "Qual a cor predominante?", render: () => <input name="color" aria-label="Cor" required autoComplete="off" /> },
    { id: "material", title: "De que material ela é feita?", hint: "Ex.: couro, linho, seda. Se não souber, escreva “Não sei”.", render: () => <input name="material" aria-label="Material" required autoComplete="off" /> },
    { id: "condition", title: "Como está a conservação?", render: () => <Choices name="condition" options={conditions} onPick={pick} /> },
    { id: "usage", title: "Há quanto tempo você usa?", optional: true, hint: "Ex.: usei 3 vezes, comprei em 2022.", render: () => <input name="usage" aria-label="Tempo de uso" autoComplete="off" /> },
    { id: "documents", title: "Tem etiquetas, embalagem ou nota?", optional: true, hint: "Conte o que acompanha a peça: dust bag, caixa, certificado, nota fiscal.", render: () => <input name="documents" aria-label="Etiquetas, embalagem e documentos" autoComplete="off" /> },
    { id: "description", title: "Descreva a peça", hint: "Modelagem, caimento, detalhes que valorizam. Quanto mais completo, melhor a proposta.", render: () => <textarea name="description" aria-label="Descrição" required minLength={4} /> },
    { id: "defects", title: "Algum defeito ou sinal de uso?", optional: true, hint: "Ser transparente agiliza a avaliação.", render: () => <textarea name="defects" aria-label="Defeitos ou sinais de uso" /> },
    { id: "photos", title: "Agora, as fotos", hint: "Frente, verso, etiqueta e eventuais defeitos. Luz natural ajuda muito.", render: () => <Upload /> },
    { id: "review", title: "Confira antes de enviar", render: () => (
      <dl className="wizard-review">
        {summary.map(([label, value, step]) => (
          <div key={label}><dt>{label}</dt><dd>{value || <span className="muted">Não informado</span>}</dd><button type="button" className="text-link" onClick={() => setIndex(step)}>Editar</button></div>
        ))}
      </dl>
    ) },
  ];
  const last = steps.length - 1;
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
      setSummary(summaryLabels.map(([key, label]) => [label, String(data.get(key) ?? "").trim(), steps.findIndex((s) => s.id === key)]));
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
    goNext();
  };

  return (
    <form ref={form} action={action} className="wizard panel" onKeyDown={onKeyDown}>
      <div className="wizard-progress" aria-hidden="true"><span style={{ width: `${((index + 1) / steps.length) * 100}%` }} /></div>
      <p className="wizard-count">Passo {index + 1} de {steps.length}{current.optional ? " · opcional" : ""}</p>
      {steps.map((step, i) => (
        <section key={step.id} data-step={i} hidden={i !== index} className="wizard-step" aria-labelledby={`wizard-q-${step.id}`}>
          <h2 id={`wizard-q-${step.id}`}>{step.title}</h2>
          {step.hint && <p className="muted">{step.hint}</p>}
          <div className="wizard-field">{step.render()}</div>
        </section>
      ))}
      <div className="wizard-actions">
        {index > 0 ? <button type="button" className="button" onClick={() => setIndex(index - 1)}>Voltar</button> : <span />}
        {index < last
          ? <button type="button" className="button primary" onClick={goNext}>{current.optional ? "Próximo (pode pular)" : "Próximo"}</button>
          : <SubmitButton pendingLabel="Enviando...">Enviar para avaliação</SubmitButton>}
      </div>
      {index < last && <p className="wizard-tip muted">Dica: aperte Enter para avançar.</p>}
    </form>
  );
}
