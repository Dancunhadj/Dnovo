import { brandInitials, brandLogoUrl } from "../lib/brands";

/** Logo da marca (enviado pelo admin) ou monograma elegante como alternativa. */
export function BrandLogo({ brand, version, size = 32 }: { brand: string; version?: string; size?: number }) {
  if (version) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="brand-logo" src={brandLogoUrl(brand, version)} alt="" width={size} height={size} loading="lazy" />
    );
  }
  return (
    <span className="brand-logo brand-monogram" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {brandInitials(brand)}
    </span>
  );
}
