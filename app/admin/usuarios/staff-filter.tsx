"use client";
import { useState, type ReactNode } from "react";

/** Contagem e caixa "Ocultar funcionários"; as linhas da equipe trazem a classe `staff-row`. */
export function StaffFilter({ total, staff, children }: { total: number; staff: number; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const shown = hidden ? total - staff : total;
  return (
    <section className={hidden ? "hide-staff" : undefined}>
      <div className="member-list-head">
        <h3 aria-live="polite">{hidden ? "Clientes" : "Todos os usuários"} ({shown})</h3>
        <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Ocultar funcionários</label>
      </div>
      {shown ? children : <p className="muted">Nenhum cliente cadastrado.</p>}
    </section>
  );
}
