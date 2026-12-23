"use client";

import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

/** Busca sempre visível no cabeçalho. */
export function SearchForm() {
  const term = useSearchParams().get("q") ?? "";
  return <SearchField term={term} />;
}

export function SearchField({ term = "" }: { term?: string }) {
  return (
    <form action="/busca" role="search" className="header-search">
      <Search size={18} aria-hidden="true" />
      <input key={term} name="q" type="search" aria-label="Buscar peça ou marca" placeholder="Buscar peça ou marca" defaultValue={term} maxLength={100} enterKeyHint="search" />
    </form>
  );
}
