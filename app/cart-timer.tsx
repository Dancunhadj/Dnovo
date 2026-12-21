"use client";
import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

/** Cronômetro discreto da reserva de carrinho (10 min). Conta a partir dos segundos calculados no servidor. */
export function CartTimer({ seconds, inline = false }: { seconds: number; inline?: boolean }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [seconds]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  if (inline) return <small className="muted">{left > 0 ? <>Reservada para você por <strong className="cart-timer-digits">{mm}:{ss}</strong></> : "Reserva de 10 min encerrada: finalize logo, outra cliente pode levar"}</small>;
  return (
    <p className="cart-timer" role="timer" aria-live="off">
      <Clock size={14} aria-hidden="true" />
      {left > 0 ? <>Peças reservadas por <strong>{mm}:{ss}</strong></> : "Reserva encerrada: finalize logo, outra cliente pode levar"}
    </p>
  );
}
