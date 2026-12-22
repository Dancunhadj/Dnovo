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
              <span className="photo-slot-box">
                <input name={slot.name} type="file" accept="image/jpeg,image/png,image/webp" required aria-label={`Foto ${slot.label.toLowerCase()}`}
                  onChange={(e) => { const file = e.target.files?.[0]; setSlots((s) => ({ ...s, [slot.name]: file ? preview(file) : undefined })); }} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {current ? <img src={current.url} alt={`${slot.label}: ${current.name}`} /> : <span className="photo-slot-plus" aria-hidden="true">+</span>}
              </span>
              <span className="photo-slot-label">{slot.label}</span>
            </label>
          );
        })}
      </div>
      <div className="photo-extra">
        <label className="photo-extra-link">
          <input name="photos_extra" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Fotos extras"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > maxExtraPhotos) { e.target.value = ""; setExtras([]); setExtraError(`Escolha no máximo ${maxExtraPhotos} fotos extras.`); return; }
              setExtraError(""); setExtras(files.map(preview));
            }} />
          {extras.length ? `Trocar fotos extras (${extras.length})` : "Enviar mais"}
        </label>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {extras.map((p) => <img key={p.url} src={p.url} width={48} height={48} alt={p.name} />)}
      </div>
      {extraError && <p className="error" role="alert">{extraError}</p>}
      <p className="muted">Frente, costas e etiqueta são obrigatórias. Em “Enviar mais” você pode incluir até 3 fotos extras (no máximo 2 MB cada).</p>
    </div>
  );
}
