"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { flushSync } from "react-dom";
import { PieceImage } from "./ui-image";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const current = images[active];

  function step(by: number) {
    setZoomed(false);
    setActive((index) => (index + by + images.length) % images.length);
  }

  // Amplia mantendo no centro da tela o ponto em que a pessoa tocou.
  function toggleZoom(event: React.MouseEvent) {
    const box = stage.current;
    if (!box) return;
    const byKeyboard = event.detail === 0;
    const rect = box.getBoundingClientRect();
    const x = byKeyboard ? 0.5 : (event.clientX - rect.left) / rect.width;
    const y = byKeyboard ? 0.5 : (event.clientY - rect.top) / rect.height;
    flushSync(() => setZoomed(!zoomed));
    box.scrollTo(x * box.scrollWidth - box.clientWidth / 2, y * box.scrollHeight - box.clientHeight / 2);
  }

  function endSwipe(event: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || zoomed || images.length < 2 || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }

  if (!current) {
    return (
      <div className="detail-gallery">
        <div className="detail-photo">
          <PieceImage name={name} />
        </div>
      </div>
    );
  }
  return (
    <div className="detail-gallery">
      <a
        className="detail-photo"
        href={current}
        aria-label="Abrir fotografia em tamanho maior"
        aria-haspopup="dialog"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <PieceImage src={current} name={images.length > 1 ? `${name}, foto ${active + 1} de ${images.length}` : name} priority />
        <span className="detail-photo-expand" aria-hidden="true">
          <Maximize2 size={18} />
        </span>
        {images.length > 1 && (
          <span className="detail-photo-count" aria-hidden="true">
            {active + 1}/{images.length}
          </span>
        )}
      </a>
      {images.length > 1 && (
        <div className="detail-thumbs" aria-label="Fotos da peça">
          {images.map((src, index) => (
            <button
              type="button"
              key={src}
              className={index === active ? "active" : undefined}
              aria-label={`Ver foto ${index + 1}`}
              aria-current={index === active ? "true" : undefined}
              onClick={() => setActive(index)}
            >
              <PieceImage src={src} name="" />
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={dialog}
        className="photo-viewer"
        aria-label={`Fotos de ${name}`}
        onClose={() => {
          setOpen(false);
          setZoomed(false);
        }}
        onKeyDown={(event) => {
          if (zoomed || images.length < 2) return;
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
      >
        {open && (
          <>
            <div
              ref={stage}
              className={zoomed ? "photo-viewer-stage is-zoomed" : "photo-viewer-stage"}
              onTouchStart={(event) => {
                touch.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
              }}
              onTouchEnd={endSwipe}
            >
              <button type="button" className="photo-viewer-zoom" aria-label={zoomed ? "Reduzir foto" : "Ampliar foto"} onClick={toggleZoom}>
                {/* Arquivo original, sem recorte: as medidas da foto não são conhecidas aqui. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={current} src={current} alt={images.length > 1 ? `${name}, foto ${active + 1} de ${images.length}` : name} />
              </button>
            </div>
            <button type="button" className="photo-viewer-control is-close" aria-label="Fechar foto" onClick={() => dialog.current?.close()}>
              <X size={22} aria-hidden="true" />
            </button>
            {images.length > 1 && (
              <>
                <button type="button" className="photo-viewer-control is-previous" aria-label="Foto anterior" onClick={() => step(-1)}>
                  <ChevronLeft size={24} aria-hidden="true" />
                </button>
                <button type="button" className="photo-viewer-control is-next" aria-label="Próxima foto" onClick={() => step(1)}>
                  <ChevronRight size={24} aria-hidden="true" />
                </button>
                <p className="photo-viewer-count" aria-live="polite">
                  {active + 1}/{images.length}
                </p>
              </>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
