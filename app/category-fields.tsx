"use client";
import { useState } from "react";
import { ageGroups, catalogItems, categories, genders } from "../domain/rules";

/** Categoria, item (subgrupo da categoria), gênero e faixa. A lista de itens acompanha a categoria escolhida. */
export function CategoryFields({ category = categories[0], item = "", gender = "", ageGroup = "Adulto" }: { category?: string; item?: string; gender?: string; ageGroup?: string }) {
  const [current, setCurrent] = useState(category);
  const items = (catalogItems as Record<string, readonly string[]>)[current] ?? [];
  return (
    <>
      <label>Categoria<select name="category" value={current} onChange={(e) => setCurrent(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label>Item<select name="item" key={current} defaultValue={items.includes(item) ? item : ""} required><option value="" disabled>Escolha o item</option>{items.map((i) => <option key={i}>{i}</option>)}</select></label>
      <label>Gênero<select name="gender" defaultValue={gender} required><option value="" disabled>Escolha</option>{genders.map((g) => <option key={g}>{g}</option>)}</select></label>
      <label>Faixa<select name="age_group" defaultValue={ageGroup} required>{ageGroups.map((a) => <option key={a}>{a}</option>)}</select></label>
    </>
  );
}
