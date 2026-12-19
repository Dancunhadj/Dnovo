import Image from "next/image";
import { PackageOpen } from "lucide-react";

export function PieceImage({ src, name, priority = false, sizes = "(max-width: 650px) 50vw, 33vw" }: { src?: string | null; name: string; priority?: boolean; sizes?: string }) {
  return src ? (
    <Image src={src} alt={name} fill sizes={sizes} priority={priority} unoptimized={src.startsWith("/api/")} />
  ) : (
    <div className="placeholder">
      <PackageOpen size={29} aria-hidden="true" />
      <span>Sem fotografia</span>
    </div>
  );
}
