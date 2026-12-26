"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowRight, X } from "lucide-react";

const STORAGE_KEY = "dnovo:boas-vindas";
const REPEAT_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const DELAY_MS = 1200;

// Quem já está entrando, criando conta ou resolvendo algo não deve ser interrompido.
const hiddenOn = ["/cadastro", "/login", "/recuperar-senha", "/checkout", "/carrinho", "/admin", "/newsletter"];

// Sem acesso ao armazenamento, o convite não abre: melhor não mostrar do que repetir a cada página.
const seenRecently = () => {
  try {
    return Date.now() - Number(localStorage.getItem(STORAGE_KEY) ?? 0) < REPEAT_AFTER_MS;
  } catch {
    return true;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
};

/** Convite de cadastro na primeira visita. O cupom é o que createWelcomeCoupon envia por e-mail a cada conta nova. */
export function WelcomePopup({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (signedIn) {
      markSeen();
      return;
    }
    if (hiddenOn.some((path) => pathname.startsWith(path)) || seenRecently()) return;

    const element = dialog.current;
    let timer: ReturnType<typeof setTimeout>;
    const open = () => {
      const busy = document.querySelector("dialog[open], body.menu-open") || document.activeElement?.matches("input, select, textarea");
      if (busy) {
        timer = setTimeout(open, DELAY_MS);
        return;
      }
      if (!element || !markSeen()) return;
      element.showModal();
      title.current?.focus();
    };
    timer = setTimeout(open, DELAY_MS);
    return () => {
      clearTimeout(timer);
      element?.close();
    };
  }, [pathname, signedIn]);

  if (signedIn) return null;

  return (
    <dialog
      ref={dialog}
      className="welcome-popup"
      aria-labelledby="welcome-title"
      aria-describedby="welcome-text"
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <div className="welcome-popup-body">
        <div className="welcome-popup-copy">
          <h2 id="welcome-title" ref={title} tabIndex={-1}>
            Seja bem-vindo à sua nova maneira de se vestir bem, economizar e ajudar o planeta.
          </h2>
          <p id="welcome-text">
            Cadastre-se e ganhe o cupom de <strong>frete grátis na sua primeira compra</strong>.
          </p>
          <Link className="button primary" href="/cadastro" onClick={close}>
            Quero meu frete grátis <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <button type="button" className="text-link" onClick={close}>
            Agora não
          </button>
          <small>O cupom chega no seu e-mail e vale por 7 dias.</small>
        </div>
        <div className="welcome-popup-photo">
          <Image src="/images/piece-0.webp" alt="" fill sizes="(max-width: 640px) 100vw, 380px" />
        </div>
        <button type="button" className="welcome-popup-close" aria-label="Fechar" onClick={close}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
