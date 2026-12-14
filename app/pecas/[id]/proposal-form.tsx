"use client";

import { useId, useState } from "react";
import { brl, calculateProposalValues, DEFAULT_DIRECT_BPS, DEFAULT_FLOOR_BPS } from "../../../domain/rules";
import { formatBpsPercent, formatBrlInput, parseBrlToCents } from "../../../lib/money";
import { SubmitButton } from "../../submit-button";

export function ProposalForm({
  id,
  href,
  isRevision = false,
  inspectionSuggestedResale,
  initialResale,
  initialFloor,
  initialDirect,
  initialNote = "",
  floorBps = DEFAULT_FLOOR_BPS,
  directBps = DEFAULT_DIRECT_BPS,
  action,
}: {
  id: string;
  href: string;
  isRevision?: boolean;
  inspectionSuggestedResale?: number | null;
  initialResale?: number;
  initialFloor?: number;
  initialDirect?: number;
  initialNote?: string;
  floorBps?: number;
  directBps?: number;
  action: (formData: FormData) => Promise<void>;
}) {
  const resaleId = useId();
  const floorId = useId();
  const directId = useId();
  const noteId = useId();

  const floorPctLabel = formatBpsPercent(floorBps);
  const directPctLabel = formatBpsPercent(directBps);
  const initialDefaults = initialResale && initialResale > 0 ? calculateProposalValues(initialResale, floorBps, directBps) : null;
  const [resale, setResale] = useState(() => (initialResale && initialResale > 0 ? formatBrlInput(initialResale) ?? "" : ""));
  const [floor, setFloor] = useState(() => {
    if (initialFloor && initialFloor > 0) return formatBrlInput(initialFloor) ?? "";
    if (initialDefaults) return formatBrlInput(initialDefaults.floorCents) ?? "";
    return "";
  });
  const [direct, setDirect] = useState(() => {
    if (initialDirect && initialDirect > 0) return formatBrlInput(initialDirect) ?? "";
    if (initialDefaults) return formatBrlInput(initialDefaults.directCents) ?? "";
    return "";
  });

  function handleResaleChange(nextValue: string) {
    setResale(nextValue);
    if (!nextValue.trim()) {
      setFloor("");
      setDirect("");
      return;
    }
    const cents = parseBrlToCents(nextValue);
    if (cents > 0) {
      const { floorCents, directCents } = calculateProposalValues(cents, floorBps, directBps);
      setFloor(formatBrlInput(floorCents) ?? "");
      setDirect(formatBrlInput(directCents) ?? "");
    }
  }

  function formatOnBlur(value: string, setter: (formatted: string) => void) {
    const cents = parseBrlToCents(value);
    if (cents > 0) {
      setter(formatBrlInput(cents) ?? value);
    }
  }

  return (
    <form action={action} className="panel stack">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={href} />
      <input type="hidden" name="action" value="propose" />
      <h3>Emitir proposta verificada</h3>
      {isRevision && inspectionSuggestedResale ? (
        <p className="muted">
          Valor sugerido na inspeção física: <strong>{brl(inspectionSuggestedResale)}</strong>
        </p>
      ) : null}

      <div>
        <label htmlFor={resaleId}>Revenda estimada (R$)</label>
        <input
          id={resaleId}
          name="resale"
          type="text"
          inputMode="decimal"
          placeholder="1.000,00"
          required
          value={resale}
          onChange={(event) => handleResaleChange(event.target.value)}
          onBlur={() => formatOnBlur(resale, setResale)}
        />
        <small className="field-hint">
          Preencha a revenda estimada para calcular automaticamente o preço mínimo ({floorPctLabel}%) e a compra direta ({directPctLabel}%).
        </small>
      </div>

      <div>
        <div className="field-label-row">
          <label htmlFor={floorId}>Preço mínimo (R$)</label>
          <span className="calc-pill">{floorPctLabel}% automático · editável</span>
        </div>
        <input
          id={floorId}
          name="floor"
          type="text"
          inputMode="decimal"
          placeholder="700,00"
          required
          value={floor}
          onChange={(event) => setFloor(event.target.value)}
          onBlur={() => formatOnBlur(floor, setFloor)}
        />
      </div>

      <div>
        <div className="field-label-row">
          <label htmlFor={directId}>Compra direta (R$)</label>
          <span className="calc-pill">{directPctLabel}% automático · editável</span>
        </div>
        <input
          id={directId}
          name="direct"
          type="text"
          inputMode="decimal"
          placeholder="250,00"
          required
          value={direct}
          onChange={(event) => setDirect(event.target.value)}
          onBlur={() => formatOnBlur(direct, setDirect)}
        />
      </div>

      <div>
        <label htmlFor={noteId}>Condições e observações</label>
        <textarea id={noteId} name="note" maxLength={1000} defaultValue={initialNote} />
      </div>

      <SubmitButton>Aprovar e enviar proposta</SubmitButton>
    </form>
  );
}
