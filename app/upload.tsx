"use client";
import { useEffect, useState } from "react";

type Preview = { url: string; name: string };
const required = [
  { name: "photo_front", label: "Frente" },
  { name: "photo_back", label: "Costas" },
  { name: "photo_tag", label: "Etiqueta" },
] as const;
export const maxExtraPhotos = 3;

/** Três fotos obrigatórias (frente, costas, etiqueta) e um quadrado para até 3 extras: máximo de 6 no total. */
export function Upload() {
  const [slots, setSlots] = useState<Record<string, Preview | undefined>>({});
  const [extras, setExtras] = useState<Preview[]>([]);
  const [extraError, setExtraError] = useState("");
  useEffect(() => () => Object.values(slots).forEach((p) => p && URL.revokeObjectURL(p.url)), [slots]);
  useEffect(() => () => extras.forEach((p) => URL.revokeObjectURL(p.url)), [extras]);
  const preview = (file: File) => ({ url: URL.createObjectURL(file), name: file.name });

  return (
    <div className="span-2">
      <div className="photo-slots">
        {required.map((slot) => {
          const current = slots[slot.name];
          return (
            <label key={slot.name} className={`photo-slot${current ? " is-filled" : ""}`}>
              <input name={slot.name} type="file" accept="image/jpeg,image/png,image/webp" required aria-label={`Foto ${slot.label.toLowerCase()}`}
                onChange={(e) => { const file = e.target.files?.[0]; setSlots((s) => ({ ...s, [slot.name]: file ? preview(file) : undefined })); }} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {current && <img src={current.url} alt={`${slot.label}: ${current.name}`} />}
              <span className="photo-slot-label">{slot.label}<small>{current ? "Trocar" : "Obrigatória"}</small></span>
            </label>
          );
        })}
        <label className={`photo-slot is-extra${extras.length ? " is-filled" : ""}`}>
          <input name="photos_extra" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Fotos extras"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > maxExtraPhotos) { e.target.value = ""; setExtras([]); setExtraError(`Escolha no máximo ${maxExtraPhotos} fotos extras.`); return; }
              setExtraError(""); setExtras(files.map(preview));
            }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {extras[0] && <img src={extras[0].url} alt={extras[0].name} />}
          <span className="photo-slot-label">{extras.length ? `+${extras.length} extra${extras.length > 1 ? "s" : ""}` : "+ Mais fotos"}<small>{extras.length ? "Trocar" : `Opcional, até ${maxExtraPhotos}`}</small></span>
        </label>
      </div>
      {extras.length > 1 && (
        // eslint-disable-next-line @next/next/no-img-element
        <div className="preview-grid">{extras.map((p) => <img key={p.url} src={p.url} width={64} height={64} alt={p.name} />)}</div>
      )}
      {extraError && <p className="error" role="alert">{extraError}</p>}
      <p className="muted">Mínimo de 3 fotos (frente, costas e etiqueta), até 6 no total, com no máximo 2 MB cada.</p>
    </div>
  );
}
