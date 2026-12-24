"use client";
import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { subscribe } from "./actions";
import { SubmitButton } from "./submit-button";

/** Inscrição na newsletter: a resposta aparece junto do formulário, sem sair do lugar. */
export function NewsletterForm() {
  const [state, action] = useActionState(subscribe, null);
  return (
    <form action={action} className="newsletter">
      <label htmlFor="newsletter">Seu e-mail</label>
      <div>
        <input id="newsletter" name="email" type="email" required placeholder="voce@exemplo.com" />
        <SubmitButton pendingLabel="Enviando...">Inscrever-se</SubmitButton>
      </div>
      {state && (
        <p className={state.ok ? "notice" : "notice error"} role={state.ok ? "status" : "alert"}>
          {state.ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
          <span>{state.message}</span>
        </p>
      )}
    </form>
  );
}
