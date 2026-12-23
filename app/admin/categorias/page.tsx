import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { rows } from "../../../lib/db";
import { getCatalog } from "../../../lib/catalog";
import { catalogAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Notice, PageTitle, TextLink } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categorias e subcategorias", robots: { index: false, follow: false } };

export default async function AdminCategoriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const [query, catalog, counts] = await Promise.all([
    searchParams,
    getCatalog(),
    rows<{ category: string; item: string; n: number }>("SELECT category,item,count(*)::int n FROM products WHERE status<>'withdrawn' GROUP BY category,item"),
  ]);
  const count = (category: string, item?: string) =>
    counts.filter((c) => c.category === category && (item === undefined || c.item === item)).reduce((a, c) => a + c.n, 0);

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Categorias e subcategorias">
        <p>
          As categorias e subcategorias aparecem no cadastro de peças, na tabela de peças e nos filtros da loja. Ao renomear, as peças
          já cadastradas acompanham o novo nome. Só dá para excluir o que não tem peças.
        </p>
      </PageTitle>
      <Notice query={query} />
      <form action={catalogAction} className="panel catalog-admin-add">
        <input type="hidden" name="op" value="add-category" />
        <label>Nova categoria<input name="name" required maxLength={60} placeholder="Ex.: Infantil, Casa" /></label>
        <SubmitButton className="button primary">Adicionar categoria</SubmitButton>
      </form>
      <div className="catalog-admin-list">
        {catalog.categories.map((category) => (
          <section className="panel catalog-admin-category" key={category}>
            <div className="catalog-admin-head">
              <form action={catalogAction} className="catalog-admin-inline">
                <input type="hidden" name="op" value="rename-category" />
                <input type="hidden" name="category" value={category} />
                <input name="name" defaultValue={category} required maxLength={60} aria-label={"Nome da categoria " + category} className="catalog-admin-title" />
                <SubmitButton className="button">Salvar</SubmitButton>
              </form>
              <span className="muted">{count(category)} peças</span>
              {count(category) === 0 && (
                <form action={catalogAction}>
                  <input type="hidden" name="op" value="remove-category" />
                  <input type="hidden" name="category" value={category} />
                  <button className="text-link danger-link">Excluir categoria</button>
                </form>
              )}
            </div>
            <ul className="catalog-admin-items">
              {(catalog.items[category] ?? []).map((item) => (
                <li key={item}>
                  <form action={catalogAction} className="catalog-admin-inline">
                    <input type="hidden" name="op" value="rename-item" />
                    <input type="hidden" name="category" value={category} />
                    <input type="hidden" name="item" value={item} />
                    <input name="name" defaultValue={item} required maxLength={100} aria-label={"Nome da subcategoria " + item} />
                    <SubmitButton className="button">Salvar</SubmitButton>
                  </form>
                  <span className="muted">{count(category, item)}</span>
                  {count(category, item) === 0 && (
                    <form action={catalogAction}>
                      <input type="hidden" name="op" value="remove-item" />
                      <input type="hidden" name="category" value={category} />
                      <input type="hidden" name="item" value={item} />
                      <button className="text-link danger-link">Excluir</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
            <form action={catalogAction} className="catalog-admin-inline">
              <input type="hidden" name="op" value="add-item" />
              <input type="hidden" name="category" value={category} />
              <input name="name" required maxLength={100} placeholder={"Nova subcategoria em " + category} aria-label={"Nova subcategoria em " + category} />
              <SubmitButton className="button primary">Adicionar</SubmitButton>
            </form>
          </section>
        ))}
      </div>
    </div>
  );
}
