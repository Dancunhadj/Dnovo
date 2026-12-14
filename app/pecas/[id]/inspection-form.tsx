"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { formatBrlInput } from "../../../lib/money";
import { SubmitButton } from "../../submit-button";

export function InspectionForm({
  id,
  href,
  currentResale,
  action,
}: {
  id: string;
  href: string;
  currentResale?: number;
  action: (formData: FormData) => Promise<void>;
}) {
  const [result, setResult] = useState<"approved" | "rejected" | "divergence">("approved");
  const [previews, setPreviews] = useState<{ url: string; name: string }[]>([]);

  useEffect(() => {
    return () => {
      previews.forEach((photo) => URL.revokeObjectURL(photo.url));
    };
  }, [previews]);

  return (
    <form action={action} className="panel stack">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={href} />
      <input type="hidden" name="action" value="inspect" />
      <h3>Inspeção física</h3>
      <p>Confira fotos, marca, etiquetas, medidas, conservação, defeitos e indícios de falsificação.</p>

      <label>
        Resultado
        <select
          name="result"
          value={result}
          onChange={(event) => setResult(event.target.value as "approved" | "rejected" | "divergence")}
        >
          <option value="approved">Aprovado</option>
          <option value="rejected">Rejeitado</option>
          <option value="divergence">Revisar proposta</option>
        </select>
      </label>

      {result === "divergence" && (
        <div className="stack">
          <label>
            Novo valor sugerido (R$)
            <input
              name="suggested_resale"
              type="text"
              inputMode="decimal"
              placeholder={formatBrlInput(currentResale) ?? "850,00"}
              required
            />
          </label>
          <p className="muted">Sugestão de novo valor de revenda para revisão da proposta comercial.</p>
        </div>
      )}

      <div>
        <label>
          Anexar imagens da inspeção
          <input
            name="photos"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              setPreviews(
                Array.from(event.target.files ?? [])
                  .slice(0, 6)
                  .map((file) => ({ url: URL.createObjectURL(file), name: file.name })),
              );
            }}
          />
        </label>
        <p className="muted">Opcional. Até 6 fotos (JPEG, PNG ou WebP), com no máximo 2 MB cada.</p>
        {previews.length > 0 && (
          <div className="preview-grid">
            {previews.map((photo) => (
              <Image key={photo.url} src={photo.url} width={80} height={80} alt={photo.name} unoptimized />
            ))}
          </div>
        )}
      </div>

      <label>
        Observações da inspeção
        <textarea name="note" required maxLength={1000} />
      </label>

      <SubmitButton>Registrar inspeção</SubmitButton>
    </form>
  );
}
