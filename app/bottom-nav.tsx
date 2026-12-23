"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, Shirt, Tag, UserRound } from "lucide-react";

const items = [
  { href: "/", label: "Início", Icon: Home },
  { href: "/comprar", label: "Comprar", Icon: Shirt },
  { href: "/venda", label: "Vender", Icon: Tag },
  { href: "/favoritos", label: "Favoritos", Icon: Heart },
  { href: "/conta", label: "Conta", Icon: UserRound },
];

// Telas com ação fixa própria ou preenchimento longo ficam sem a barra.
const hiddenOn = ["/produto/", "/checkout", "/cadastrar-peca", "/admin"];

export function BottomNav() {
  const pathname = usePathname();
  if (hiddenOn.some((path) => pathname.startsWith(path))) return null;
  return (
    <nav aria-label="Atalhos" className="bottom-nav">
      {items.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
          <Icon size={21} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
