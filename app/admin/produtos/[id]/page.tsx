import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { currentUser, permitted } from "../../../../lib/auth";
import { one, rows } from "../../../../lib/db";
import { PRODUCT_STATUS_SQL } from "../../../../lib/shop";
import { getCatalog } from "../../../../lib/catalog";
import { brl, conditions } from "../../../../domain/rules";
import { privateFlaws, publicFlaws } from "../../../../domain/measures";
import { MeasureFields } from "../../../measure-fields";
import { CategoryFields } from "../../../category-fields";
import { productDeleteAction, productEditAction } from "../../../actions";
import { SubmitButton } from "../../../submit-button";
import { Notice, PageTitle, PieceImage, Status, TextLink } from "../../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editar peça", robots: { index: false, follow: false } };

type Item = {
  id: string; slug: string; sku: string; name: string; brand: string; category: string; item: string; gender: string; age_group: string; size: string; color: string; material: string;
  condition: string; description: string; image: string | null; price: number; initial_price: number; floor: number; mode: string; status: string; featured: boolean; free_shipping: boolean; retail_price: number | null;
  submission_id: string | null; details: Record<string, unknown> | null;
};
const reasons: Record<string, string> = { manual: "Edição manual", depreciation: "Curva de desconto", clearance: "Liquidação" };

export default async function AdminProductEditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "catalog")) notFound();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [item, history] = await Promise.all([
    one<Item>(`SELECT id,slug,sku,name,brand,category,item,gender,age_group,size,color,material,condition,description,image,price,initial_price,floor,mode,${PRODUCT_STATUS_SQL} status,featured,free_shipping,retail_price,submission_id,(SELECT s.details FROM submissions s WHERE s.id=p.submission_id) details FROM products p WHERE id=$1`, [id]),
    rows<{ prior: number; price: number; reason: string; created_at: string }>("SELECT prior,price,reason,created_at FROM price_history WHERE product_id=$1 ORDER BY created_at DESC LIMIT 10", [id]),
  ]);
  if (!item) notFound();
  const priceLocked = item.status !== "available";
  const pendingFlaws = privateFlaws(item.details);
  const money = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
  return (
    <div className="wrap page">
      <TextLink href="/admin/produtos">Todos os produtos</TextLink>
      <PageTitle kicker={item.sku} title={"Editar: " + item.name}>
        <p>
          <Status value={item.status} /> {item.mode === "consigned" ? "Peça consignada" : "Estoque próprio"} ·{" "}
          <Link href={"/produto/" + item.slug}>Ver na loja</Link>
        </p>
      </PageTitle>
      <Notice query={query} />
      <div className="split">
        <form action={productEditAction} className="panel fields">
          <input type="hidden" name="id" value={item.id} />
          <label className="span-2">Nome<input name="name" defaultValue={item.name} required minLength={2} maxLength={200} /></label>
          <label>Marca<input name="brand" defaultValue={item.brand} required maxLength={200} /></label>
          <CategoryFields catalog={await getCatalog()} category={item.category} item={item.item} gender={item.gender} ageGroup={item.age_group || "Adulto"} />
          <label>Tamanho<input name="size" defaultValue={item.size} required maxLength={40} /></label>
          {item.submission_id && <MeasureFields values={item.details} />}
          <label>Cor<input name="color" defaultValue={item.color} maxLength={80} /></label>
          <label>Material<input name="material" defaultValue={item.material} maxLength={120} /></label>
          <label>Estado<select name="condition" defaultValue={item.condition}>{conditions.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="span-2">Descrição<textarea name="description" defaultValue={item.description} required minLength={4} maxLength={2000} rows={6} /></label>
          {item.submission_id && <>
            <label className="span-2">Defeitos e sinais de uso<textarea name="flaws" defaultValue={pendingFlaws || publicFlaws(item.details)} maxLength={1000} rows={3} /></label>
            {pendingFlaws
              ? <label className="span-2"><input type="checkbox" name="publish_flaws" />Mostrar este texto no anúncio. Ele foi escrito como registro interno e ainda não aparece; revise antes de marcar.</label>
              : <><input type="hidden" name="publish_flaws" value="on" /><p className="span-2 muted">Aparece no anúncio. Deixe em branco se não houver.</p></>}
          </>}
          <label>
            Preço (R$)
            <input name="price" defaultValue={money(item.price)} inputMode="decimal" required readOnly={priceLocked} />
          </label>
          <label>
            Valor no varejo, peça nova (R$)
            <input name="retail_price" defaultValue={item.retail_price ? money(item.retail_price) : ""} inputMode="decimal" placeholder="Opcional" />
          </label>
          <label><input type="checkbox" name="featured" defaultChecked={item.featured} />Destacar na página inicial</label>
          <label><input type="checkbox" name="free_shipping" defaultChecked={Boolean(item.free_shipping)} />Frete grátis (promoção)</label>
          <p className="span-2 muted">
            {priceLocked
              ? "O preço fica bloqueado enquanto a peça está aguardando pagamento, vendida, retirada ou excluída."
              : item.mode === "consigned"
                ? actor.role === "superadmin"
                  ? `Peça consignada, mínimo do contrato ${brl(item.floor)}. Como Super Admin, você pode vender abaixo dele.`
                  : `Peça consignada: o preço não pode ficar abaixo do mínimo do contrato (${brl(item.floor)}). Só o Super Admin pode ir abaixo.`
                : "A curva de desconto continua a partir do novo preço."}
          </p>
          <SubmitButton className="button primary span-2">Salvar alterações</SubmitButton>
        </form>
        <aside className="stack">
          <section className="panel">
            <div className="ficha-photo"><PieceImage src={item.image} name={item.name} /></div>
            <p className="muted">Preço atual {brl(item.price)} · Preço inicial {brl(item.initial_price)}</p>
          </section>
          {item.status === "available" && (
            <form action={productDeleteAction} className="panel stack danger-zone">
              <input type="hidden" name="id" value={item.id} />
              <h3>Excluir peça</h3>
              <p className="muted">A peça sai da loja, dos carrinhos e dos favoritos. O histórico fica guardado.</p>
              <label><input type="checkbox" name="confirm" required />Confirmo que quero excluir esta peça</label>
              <SubmitButton className="button danger">Excluir peça</SubmitButton>
            </form>
          )}
          <section className="panel">
            <h3>Histórico de preço</h3>
            {history.length === 0 ? <p className="muted">Sem alterações de preço.</p> : history.map((h, i) => (
              <div className="row" key={i}>
                <span className="grow">{new Date(h.created_at).toLocaleDateString("pt-BR")} · {reasons[h.reason] ?? h.reason}</span>
                <span>{brl(h.prior)} → {brl(h.price)}</span>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
