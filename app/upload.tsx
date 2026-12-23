"use client";
import { useEffect, useRef, useState, type ChangeEvent } from "react";

type Preview = { url: string; name: string };
const required = [
  { name: "photo_front", label: "Frente", optional: false },
  { name: "photo_back", label: "Costas", optional: false },
  { name: "photo_tag", label: "Etiqueta", optional: true },
] as const;
export const maxExtraPhotos = 3;
const extraSlots = Array.from({ length: maxExtraPhotos }, (_, i) => `photo_extra_${i}`);
const accept = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const maxSide = 1600;
const maxBytes = 1_900_000;

/** Reduz a foto no navegador (fotos de celular passam de 2 MB e podem vir em HEIC) e devolve um JPEG. */
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  }
  throw new Error("too-big");
}

/** Frente e costas obrigatórias, etiqueta opcional, e até 3 extras em "Enviar mais": máximo de 6 no total. */
export function Upload() {
  const [previews, setPreviews] = useState<Record<string, Preview | undefined>>({});
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const urls = useRef(new Set<string>());
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const setPreview = (name: string, file?: File) => setPreviews((all) => {
    const old = all[name];
    if (old) { URL.revokeObjectURL(old.url); urls.current.delete(old.url); }
    if (!file) return { ...all, [name]: undefined };
    const url = URL.createObjectURL(file); urls.current.add(url);
    return { ...all, [name]: { url, name: file.name } };
  });
  const clear = (name: string) => { const input = inputs.current[name]; if (input) input.value = ""; setPreview(name); };

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const slot = input.dataset.slot!;
    const original = input.files?.[0];
    if (!original) { setPreview(slot); return; }
    setError(""); setBusy((n) => n + 1);
    try {
      const file = await shrink(original);
      const list = new DataTransfer(); list.items.add(file); input.files = list.files;
      setPreview(slot, file);
    } catch {
      input.value = ""; setPreview(slot);
      setError("Não conseguimos abrir essa foto. Tente outra imagem (JPG, PNG ou foto da galeria).");
    } finally { setBusy((n) => n - 1); }
  };

  const extrasUsed = extraSlots.filter((name) => previews[name]);
  const nextExtra = extraSlots.find((name) => !previews[name]);

  return (
    <div className="span-2" aria-busy={busy > 0}>
      <div className="photo-slots">
        {required.map((slot) => {
          const current = previews[slot.name];
          return (
            <label key={slot.name} className={`photo-slot${current ? " is-filled" : ""}`}>
              <span className="photo-slot-box">
                <input ref={(el) => { inputs.current[slot.name] = el; }} name={slot.name} data-slot={slot.name} type="file" accept={accept} required={!slot.optional} aria-label={`Foto ${slot.label.toLowerCase()}`} onChange={onPick} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {current ? <img src={current.url} alt={`${slot.label}: ${current.name}`} /> : <span className="photo-slot-plus" aria-hidden="true">+</span>}
              </span>
              <span className="photo-slot-label">{slot.label}{slot.optional && <small> (opcional)</small>}</span>
            </label>
          );
        })}
      </div>
      <div className="photo-extra">
        {extraSlots.map((name, i) => (
          <input key={name} id={name} ref={(el) => { inputs.current[name] = el; }} name="photos_extra" data-slot={name} type="file" accept={accept} className="photo-extra-input" tabIndex={-1} aria-label={`Foto extra ${i + 1}`} onChange={onPick} />
        ))}
        {extrasUsed.map((name) => (
          <span key={name} className="photo-extra-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previews[name]!.url} width={56} height={56} alt={previews[name]!.name} />
            <button type="button" aria-label="Remover foto extra" onClick={() => clear(name)}>×</button>
          </span>
        ))}
        {nextExtra && <label htmlFor={nextExtra} className="photo-extra-link">Enviar mais{extrasUsed.length ? ` (${maxExtraPhotos - extrasUsed.length} restante${maxExtraPhotos - extrasUsed.length > 1 ? "s" : ""})` : ""}</label>}
      </div>
      {busy > 0 && <p className="muted" role="status">Preparando foto...</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted">Frente e costas são obrigatórias; a etiqueta é opcional. Em “Enviar mais” você pode incluir até 3 fotos extras, uma de cada vez.</p>
    </div>
  );
}
