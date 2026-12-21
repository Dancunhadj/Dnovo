"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Catalog } from "../../../lib/catalog";
import { productsSaveAction, type ProductRowEdit } from "../../actions";
import { ProductRow, rowFormId, type TableProduct } from "./product-row";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Muda quando os dados salvos mudam, para a linha voltar a mostrar o que está no banco. */
const rowKey = (p: TableProduct) =>
  JSON.stringify([p.id, p.name, p.brand, p.category, p.item, p.gender, p.age_group, p.size, p.condition, p.price, p.featured, p.free_shipping, p.status]);

function readRow(id: string): ProductRowEdit {
  const data = new FormData(document.getElementById(rowFormId(id)) as HTMLFormElement);
  const value = (name: string) => String(data.get(name) ?? "");
  return {
    id, name: value("name"), brand: value("brand"), category: value("category"), item: value("item"), gender: value("gender"), age_group: value("age_group"),
    size: value("size"), condition: value("condition"), price: value("price"), featured: data.has("featured"), free_shipping: data.has("free_shipping"),
  };
}

export function ProductTable({ items, back, catalog }: { items: TableProduct[]; back: string; catalog: Catalog }) {
  const router = useRouter();
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, startSaving] = useTransition();
  const pending = items.filter((p) => dirty.has(p.id)).map((p) => p.id);
  const unsaved = pending.length > 0;

  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (!window.confirm("Há alterações não salvas. Sair mesmo assim?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); };
  }, [unsaved]);

  const onEdit = (id: string) => {
    setDirty((d) => (d.has(id) ? d : new Set(d).add(id)));
    setMessage(null);
  };

  const save = () => {
    if (!pending.every((id) => (document.getElementById(rowFormId(id)) as HTMLFormElement).reportValidity())) return;
    const edits = pending.map(readRow);
    startSaving(async () => {
      try {
        const result = await productsSaveAction(edits);
        const failed = Object.keys(result.errors).length;
        const done = result.saved.length ? plural(result.saved.length, "peça salva.", "peças salvas.") : "";
        startSaving(() => {
          setDirty((d) => new Set([...d].filter((id) => !result.saved.includes(id))));
          setErrors(result.errors);
          setMessage({
            text: result.error ?? [done, failed ? `${failed} com erro: corrija as linhas em vermelho e salve de novo.` : ""].filter(Boolean).join(" "),
            error: Boolean(result.error) || failed > 0,
          });
          if (result.saved.length) router.refresh();
        });
      } catch {
        startSaving(() => setMessage({ text: "Não foi possível salvar. Verifique a conexão e tente novamente.", error: true }));
      }
    });
  };

  return (
    <>
      <div className="admin-table-wrap" inert={saving}>
        <table className="admin-table">
          <thead>
            <tr>
              <th aria-label="Foto" />
              <th>Código</th><th>Nome</th><th>Marca</th><th>Categoria</th><th>Item</th><th>Gênero</th><th>Faixa</th>
              <th>Tam.</th><th>Estado</th><th>Preço (R$)</th><th>Destaque</th><th>Frete grátis</th><th>Situação</th><th>Responsável</th><th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <ProductRow key={rowKey(p)} p={p} back={back} catalog={catalog} dirty={dirty.has(p.id)} error={errors[p.id]}
                othersDirty={pending.some((id) => id !== p.id)} onEdit={onEdit} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="admin-save-bar">
        <p role="status" className={message?.error ? "is-error" : undefined}>
          {message?.text ?? (unsaved ? plural(pending.length, "peça com alterações não salvas", "peças com alterações não salvas") : "")}
        </p>
        <button type="button" className="button primary" disabled={!unsaved || saving} aria-busy={saving} onClick={save}>
          {saving ? "Salvando..." : unsaved ? `Salvar alterações (${pending.length})` : "Salvar alterações"}
        </button>
      </div>
    </>
  );
}
