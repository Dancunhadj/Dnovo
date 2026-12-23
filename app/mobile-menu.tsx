"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";

type Item = { href: string; label: string };

export function MobileMenu({ shop, more }: { shop: Item[]; more: Item[] }) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (value: boolean) => setOpenAt(value ? pathname : null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpenAt(null);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("menu-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("menu-open");
    };
  }, [open]);

  const current = (href: string) => (pathname === href ? "page" : undefined);

  return (
    <>
      <button
        type="button"
        className="utility-link menu-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Abrir menu"
        onClick={() => setOpen(true)}
      >
        <Menu size={21} aria-hidden="true" />
      </button>
      <div id={panelId} className="mobile-menu" hidden={!open}>
        <button type="button" className="mobile-menu-backdrop" aria-label="Fechar menu" tabIndex={-1} onClick={() => setOpen(false)} />
        <nav aria-label="Menu" className="mobile-menu-panel">
          <div className="mobile-menu-head">
            <span>Menu</span>
            <button type="button" className="utility-link" aria-label="Fechar menu" onClick={() => setOpen(false)}>
              <X size={21} aria-hidden="true" />
            </button>
          </div>
          <p className="eyebrow">Loja</p>
          <ul>
            {shop.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={current(item.href)}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link className="button button-gold mobile-menu-cta" href="/venda">
            Venda suas peças <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <p className="eyebrow">D Novo</p>
          <ul className="mobile-menu-secondary">
            {more.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={current(item.href)}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
