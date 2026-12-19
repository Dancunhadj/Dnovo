import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { brandLogoVersions, suggestedDomain, suggestionUrl } from "../../../lib/brands";
import { brandLogoAction } from "../../actions";
import { BrandLogo } from "../../brand-logo";
import { SubmitButton } from "../../submit-button";
import { Empty, Notice, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Logos das marcas", robots: { index: false, follow: false } };

export default async function AdminBrandsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "settings")) notFound();

  const [query, products, logos] = await Promise.all([
    searchParams,
    rows<{ brand: string; available: number }>(
      "SELECT brand,count(*) FILTER(WHERE status='available')::int available FROM products GROUP BY brand ORDER BY brand",
    ),
    brandLogoVersions(),
  ]);
  const brands = [...products];
  for (const brand of logos.keys()) if (!brands.some((b) => b.brand === brand)) brands.push({ brand, available: 0 });
  brands.sort((a, b) => a.brand.localeCompare(b.brand, "pt-BR"));
  const missing = brands.filter((b) => !logos.has(b.brand)).length;

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Logos das marcas">
        <p>
          Os logos aparecem na seleção de marcas da página inicial e na página Marcas. Envie o arquivo oficial ou use a sugestão
          buscada no site da marca. Sem logo, exibimos um monograma com as iniciais.
        </p>
      </PageTitle>
      <Notice query={query} />
      {brands.length === 0 ? (
        <Empty>Nenhuma marca ainda. As marcas aparecem aqui assim que houver peças no catálogo.</Empty>
      ) : (
        <>
          <p className="muted">
            {brands.length} {brands.length === 1 ? "marca" : "marcas"} · {missing ? `${missing} sem logo` : "todas com logo"}
          </p>
          <div className="brand-admin-list">
            {brands.map((b) => {
              const version = logos.get(b.brand);
              const domain = suggestedDomain(b.brand);
              return (
                <section className="panel brand-admin-row" key={b.brand}>
                  <div className="brand-admin-current">
                    <BrandLogo brand={b.brand} version={version} height={80} />
                    <div>
                      <h3>{b.brand}</h3>
                      <p className="muted">
                        {b.available} {b.available === 1 ? "peça disponível" : "peças disponíveis"} · {version ? "logo cadastrado" : "usando monograma"}
                      </p>
                      {version && (
                        <form action={brandLogoAction}>
                          <input type="hidden" name="brand" value={b.brand} />
                          <input type="hidden" name="mode" value="remove" />
                          <button className="brand-admin-remove">Remover logo</button>
                        </form>
                      )}
                    </div>
                  </div>
                  <form action={brandLogoAction} className="brand-admin-form">
                    <input type="hidden" name="brand" value={b.brand} />
                    <input type="hidden" name="mode" value="suggestion" />
                    <span className="brand-admin-label">Sugestão do site da marca</span>
                    <div className="brand-admin-suggestion">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={suggestionUrl(domain)} alt={"Sugestão de ícone para " + b.brand} width={112} height={56} loading="lazy" referrerPolicy="no-referrer" />
                      <label>
                        Site oficial
                        <input name="domain" defaultValue={domain} required inputMode="url" />
                      </label>
                    </div>
                    <SubmitButton>Usar sugestão</SubmitButton>
                  </form>
                  <form action={brandLogoAction} className="brand-admin-form">
                    <input type="hidden" name="brand" value={b.brand} />
                    <input type="hidden" name="mode" value="upload" />
                    <label>
                      <span className="brand-admin-label">Enviar arquivo</span>
                      <input name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" required />
                    </label>
                    <p className="muted brand-admin-hint">PNG com fundo transparente ou SVG, até 2 MB.</p>
                    <SubmitButton>Salvar logo</SubmitButton>
                  </form>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
