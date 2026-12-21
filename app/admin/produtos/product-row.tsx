"use client";
import { useState } from "react";
import Link from "next/link";
import { ageGroups, conditions, genders } from "../../../domain/rules";
import type { Catalog } from "../../../lib/catalog";
import { productDeleteAction, productEditAction } from "../../actions";

export type TableProduct = {
  id: string; slug: string; sku: string; name: string; brand: string; category: string; item: string; gender: string; age_group: string;
  size: string; color: string; material: string; condition: string; description: string; price: number; floor: number; mode: string; status: string; featured: boolean; free_shipping?: boolean; image: string | null;
  owner_name: string | null; owner_email: string | null;
};
const statusLabel: Record<string, string> = { available: "Disponível", reserved: "Reservada", sold: "Vendida", withdrawn: "Retirada" };

/** Uma linha editável da tabela: cada campo pertence ao formulário da linha pelo atributo form. */
export function ProductRow({ p, back, catalog }: { p: TableProduct; back: string; catalog: Catalog }) {
  const [category, setCategory] = useState(p.category);
  const [dirty, setDirty] = useState(false);
  const f = "row-" + p.id;
  const items = catalog.items[category] ?? [];
  const categories = catalog.categories.includes(category) ? catalog.categories : [category, ...catalog.categories];
  const priceLocked = p.status !== "available";
  return (
    <tr className={dirty ? "is-dirty" : undefined} onChange={() => setDirty(true)}>
      <td className="cell-photo">{p.image ? <img src={p.image} alt="" width={44} height={44} loading="lazy" /> : <span className="cell-noimg" />}</td>
      <td><Link href={"/produto/" + p.slug} target="_blank">{p.sku.replace(/^DN-/, "").slice(0, 10)}</Link></td>
      <td><input form={f} name="name" defaultValue={p.name} required minLength={2} aria-label="Nome" className="cell-wide" /></td>
      <td><input form={f} name="brand" defaultValue={p.brand} required aria-label="Marca" /></td>
      <td><select form={f} name="category" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoria">{categories.map((c) => <option key={c}>{c}</option>)}</select></td>
      <td><select form={f} name="item" key={category} defaultValue={items.includes(p.item) ? p.item : ""} required aria-label="Item"><option value="" disabled>Escolha</option>{items.map((i) => <option key={i}>{i}</option>)}</select></td>
      <td><select form={f} name="gender" defaultValue={p.gender} required aria-label="Gênero"><option value="" disabled>Escolha</option>{genders.map((g) => <option key={g}>{g}</option>)}</select></td>
      <td><select form={f} name="age_group" defaultValue={p.age_group || "Adulto"} aria-label="Faixa">{ageGroups.map((a) => <option key={a}>{a}</option>)}</select></td>
      <td><input form={f} name="size" defaultValue={p.size} required aria-label="Tamanho" className="cell-narrow" /></td>
      <td><select form={f} name="condition" defaultValue={p.condition} aria-label="Estado">{conditions.map((c) => <option key={c}>{c}</option>)}</select></td>
      <td>
        <input form={f} name="price" defaultValue={(p.price / 100).toFixed(2).replace(".", ",")} inputMode="decimal" required readOnly={priceLocked} aria-label="Preço em reais" className="cell-price"
          title={priceLocked ? "Preço bloqueado: peça reservada, vendida ou retirada" : p.mode === "consigned" ? "Consignada: mínimo do contrato " + (p.floor / 100).toFixed(2).replace(".", ",") + " (só o Super Admin vende abaixo)" : undefined} />
      </td>
      <td className="cell-center"><input form={f} type="checkbox" name="featured" defaultChecked={p.featured} aria-label="Destaque" /></td>
      <td className="cell-center"><input form={f} type="checkbox" name="free_shipping" defaultChecked={Boolean(p.free_shipping)} aria-label="Frete grátis (promoção)" /></td>
      <td><span className={"cell-status status-" + p.status}>{statusLabel[p.status] ?? p.status}</span><br /><small className="muted">{p.mode === "consigned" ? "Consignada" : "Própria"}</small></td>
      <td className="cell-owner">{p.mode === "consigned" ? (p.owner_name ? <>{p.owner_name}{p.owner_email && <><br /><small className="muted">{p.owner_email}</small></>}</> : <span className="muted">Não informado</span>) : <span className="muted">D Novo</span>}</td>
      <td className="cell-actions">
        <form id={f} action={productEditAction}>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="color" value={p.color} />
          <input type="hidden" name="material" value={p.material} />
          <input type="hidden" name="description" value={p.description} />
          <button className="button primary" disabled={!dirty}>Salvar</button>
        </form>
        <Link href={"/admin/produtos/" + p.id} className="text-link">Ficha</Link>
        {p.status === "available" && (
          <form action={productDeleteAction} onSubmit={(e) => { if (!window.confirm(`Excluir "${p.name}" do site? A peça sai da loja, dos carrinhos e dos favoritos.`)) e.preventDefault(); }}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="confirm" value="on" />
            <button className="text-link danger-link" title="Excluir peça">Excluir</button>
          </form>
        )}
      </td>
    </tr>
  );
}
