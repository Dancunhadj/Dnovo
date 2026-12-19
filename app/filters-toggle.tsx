"use client";

import { useId, useState } from "react";
import { SlidersHorizontal } from "lucide-react";

export function FiltersToggle({ active, children }: { active: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="filters-wrap" data-open={open || undefined}>
      <button type="button" className="button filters-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <SlidersHorizontal size={17} aria-hidden="true" />
        {open ? "Fechar filtros" : "Filtrar e ordenar"}
        {active > 0 && <span className="cart-badge">{active}</span>}
      </button>
      <div id={id} className="filters-body">
        {children}
      </div>
    </div>
  );
}
