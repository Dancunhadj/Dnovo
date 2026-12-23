import { brandInitials, brandLogoUrl } from "../lib/brands";

/** Logo da marca (enviado pelo admin) ou monograma elegante como alternativa. */
export function BrandLogo({ brand, version, height = 48, alt = "" }: { brand: string; version?: string; height?: number; alt?: string }) {
  const width = height * 2;
  if (version) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="brand-logo" src={brandLogoUrl(brand, version)} alt={alt} width={width} height={height} loading="lazy" />
    );
  }
  return (
    <span className="brand-logo brand-monogram" aria-hidden="true" style={{ width, height, fontSize: Math.round(height * 0.38) }}>
      {brandInitials(brand)}
    </span>
  );
}
