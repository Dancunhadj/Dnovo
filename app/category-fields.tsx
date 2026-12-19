"use client";
import { useState } from "react";
import { ageGroups, genders } from "../domain/rules";
import type { Catalog } from "../lib/catalog";

/** Categoria, item (subgrupo da categoria), gênero e faixa. A lista de itens acompanha a categoria escolhida. */
export function CategoryFields({ catalog, category, item = "", gender = "", ageGroup = "Adulto" }: { catalog: Catalog; category?: string; item?: string; gender?: string; ageGroup?: string }) {
  const [current, setCurrent] = useState(category ?? catalog.categories[0]);
  const items = catalog.items[current] ?? [];
  const categories = catalog.categories.includes(current) ? catalog.categories : [current, ...catalog.categories];
  return (
    <>
      <label>Categoria<select name="category" value={current} onChange={(e) => setCurrent(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Item<select name="item" key={current} defaultValue={items.includes(item) ? item : ""} required><option value="" disabled>Escolha o item</option>{items.map((i) => <option key={i}>{i}</option>)}</select></label>
      <label>Gênero<select name="gender" defaultValue={gender} required><option value="" disabled>Escolha</option>{genders.map((g) => <option key={g}>{g}</option>)}</select></label>
      <label>Faixa<select name="age_group" defaultValue={ageGroup} required>{ageGroups.map((a) => <option key={a}>{a}</option>)}</select></label>
    </>
  );
}
