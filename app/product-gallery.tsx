"use client";

import { useState } from "react";
import { PieceImage } from "./ui-image";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const current = images[active];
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
      <a className="detail-photo" href={current} aria-label="Abrir fotografia em tamanho maior">
        <PieceImage src={current} name={images.length > 1 ? `${name}, foto ${active + 1} de ${images.length}` : name} priority />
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
    </div>
  );
}
