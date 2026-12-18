import { ensureBrandLogosTable } from "../../../../lib/brands";
import { one } from "../../../../lib/db";

export async function GET(request: Request) {
  const brand = new URL(request.url).searchParams.get("marca")?.trim() ?? "";
  if (!brand || brand.length > 200) return new Response(null, { status: 404 });
  const logo = await ensureBrandLogosTable()
    .then(() => one<{ data: Uint8Array; mime: string }>("SELECT data,mime FROM brand_logos WHERE brand=$1", [brand]))
    .catch(() => undefined);
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.mime,
      "Cache-Control": "public, max-age=86400",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
