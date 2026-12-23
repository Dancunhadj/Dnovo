"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="sort-select">
      <span>Ordenar</span>
      <select
        value={value}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          next.set("ordem", event.target.value);
          next.delete("pagina");
          router.push(pathname + "?" + next, { scroll: false });
        }}
      >
        <option value="recentes">Mais recentes</option>
        <option value="menor">Menor preço</option>
        <option value="maior">Maior preço</option>
        <option value="desconto">Maior desconto</option>
      </select>
    </label>
  );
}
