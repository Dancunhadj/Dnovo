import { assertPermission, type User } from "./auth";
import { database, one, rows } from "./db";
import { audit } from "./workflow";

export type Clearance = {
  id: string; product_id: string; owner_id: string | null; owner_required: boolean;
  prior_price: number; offered_price: number; prior_floor: number; reason: string;
  status: "waiting_owner" | "waiting_staff" | "applied" | "declined" | "cancelled";
  owner_decided_at: string | null;
};

type ProductPrice = {
  id: string; price: number; floor: number; cost: number;
  status: string; mode: "own" | "consigned"; owner_id: string | null;
};

export async function proposeClearance(actor: User, productId: string, offered: number, reason: string) {
  assertPermission(actor, "pricing");
  if (!Number.isInteger(offered) || offered < 1 || reason.trim().length < 4 || reason.length > 500) {
    throw new Error("Informe o preço e a justificativa da liquidação.");
  }
  return (await database()).transaction(async tx => {
    const product = await one<ProductPrice>("SELECT * FROM products WHERE id=$1 FOR UPDATE", [productId], tx);
    if (!product || product.status !== "available" || offered >= product.price) {
      throw new Error("Escolha uma peça disponível e um preço inferior ao atual.");
    }
    const belowFloor = offered < product.floor;
    if (product.mode === "own" && (belowFloor || offered < product.cost)) {
      throw new Error("O preço proposto fica abaixo do limite de estoque próprio.");
    }
    if (belowFloor && !product.owner_id) throw new Error("A peça não tem consignante apto a autorizar a alteração.");

    const pending = await one("SELECT id FROM clearances WHERE product_id=$1 AND status IN ('waiting_staff','waiting_owner')", [product.id], tx);
    if (pending) throw new Error("A peça já tem uma liquidação em andamento.");
    const created = await one<Clearance>(`INSERT INTO clearances
      (product_id,created_by,owner_id,owner_required,prior_price,offered_price,prior_floor,reason,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT DO NOTHING RETURNING *`,
      [product.id, actor.id, product.owner_id, belowFloor, product.price, offered,
        product.floor, reason.trim(), belowFloor ? "waiting_owner" : "waiting_staff"], tx,
    );
    if (!created) throw new Error("A peça já tem uma liquidação em andamento.");
    await audit(tx, actor.id, "clearance", created.id, "proposed", { offered, belowFloor });
    return created;
  });
}

export async function advanceClearance(actor: User, id: string, action: "consent" | "decline" | "apply" | "cancel") {
  const ownerDecision = action === "consent" || action === "decline";
  if (!ownerDecision) assertPermission(actor, "pricing");

  await (await database()).transaction(async tx => {
    const item = await one<Clearance>("SELECT * FROM clearances WHERE id=$1 FOR UPDATE", [id], tx);
    if (!item || (ownerDecision && item.owner_id !== actor.id)) throw new Error("Liquidação indisponível.");
    if (ownerDecision) {
      if (item.status !== "waiting_owner") throw new Error("A autorização já foi respondida.");
      await rows("UPDATE clearances SET status=$2,owner_decided_at=now() WHERE id=$1",
        [id, action === "consent" ? "waiting_staff" : "declined"], tx);
    } else if (action === "cancel") {
      if (!["waiting_owner", "waiting_staff"].includes(item.status)) throw new Error("A liquidação já foi encerrada.");
      await rows("UPDATE clearances SET status='cancelled' WHERE id=$1", [id], tx);
    } else {
      if (item.status === "applied") return;
      if (item.status !== "waiting_staff" || (item.owner_required && !item.owner_decided_at)) {
        throw new Error("A liquidação ainda depende de autorização do consignante.");
      }
      const product = await one<ProductPrice>("SELECT * FROM products WHERE id=$1 FOR UPDATE", [item.product_id], tx);
      if (!product || product.status !== "available" || product.price !== item.prior_price || product.floor !== item.prior_floor || product.owner_id !== item.owner_id) {
        throw new Error("Preço, piso ou disponibilidade mudou. Cancele a sugestão e gere uma nova.");
      }
      await rows("UPDATE products SET price=$2,floor=LEAST(floor,$2) WHERE id=$1", [product.id, item.offered_price], tx);
      await rows("INSERT INTO price_history(product_id,prior,price,reason) VALUES($1,$2,$3,$4)",
        [product.id, product.price, item.offered_price, "clearance:" + item.id], tx);
      await rows("UPDATE clearances SET status='applied',applied_at=now() WHERE id=$1", [id], tx);
    }
    await audit(tx, actor.id, "clearance", id, action, { productId: item.product_id });
  });
}
