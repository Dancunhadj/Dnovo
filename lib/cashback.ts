import { assertPermission, type User } from "./auth";
import { database, one, rows, type Queryable } from "./db";
import { audit } from "./workflow";

export type CashbackPromotion = {
  id: string;
  name: string;
  min_amount: number;
  cashback_bps: number;
  active: boolean;
  created_by: string;
  created_at: string;
  products_count?: number;
};

/**
 * Lists all cashback promotions along with the count of active/reserved products linked to each.
 */
export function listCashbackPromotions(tx?: Queryable) {
  return rows<CashbackPromotion>(
    `SELECT cp.*,
      (SELECT count(*)::int FROM products p WHERE p.cashback_promotion_id = cp.id AND p.status IN ('available', 'reserved')) AS products_count
     FROM cashback_promotions cp
     ORDER BY cp.active DESC, cp.created_at DESC`,
    [],
    tx,
  );
}

/**
 * Creates a new cashback promotion rule (e.g. "Comprou R$ 100,00, ganhou 15% de cashback").
 */
export async function createCashbackPromotion(
  actor: User,
  input: { name: string; minAmountCents: number; cashbackBps: number },
) {
  assertPermission(actor, "pricing");
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw new Error("Informe um nome entre 2 e 120 caracteres para a promoção.");
  }
  if (!Number.isInteger(input.minAmountCents) || input.minAmountCents < 100 || input.minAmountCents > 100000000) {
    throw new Error("Informe um valor mínimo válido a partir de R$ 1,00.");
  }
  if (!Number.isInteger(input.cashbackBps) || input.cashbackBps < 1 || input.cashbackBps > 9000) {
    throw new Error("Informe um percentual de cashback entre 0,01% e 90%.");
  }

  return (await database()).transaction(async (tx) => {
    const created = await one<CashbackPromotion>(
      `INSERT INTO cashback_promotions (name, min_amount, cashback_bps, active, created_by)
       VALUES ($1, $2, $3, true, $4)
       RETURNING *`,
      [name, input.minAmountCents, input.cashbackBps, actor.id],
      tx,
    );
    await audit(tx, actor.id, "cashback_promotion", created.id, "cashback.created", {
      name,
      minAmountCents: input.minAmountCents,
      cashbackBps: input.cashbackBps,
    });
    return created;
  });
}

/**
 * Activates or pauses an existing cashback promotion.
 */
export async function toggleCashbackPromotion(actor: User, id: string, active: boolean) {
  assertPermission(actor, "pricing");
  return (await database()).transaction(async (tx) => {
    const promo = await one<CashbackPromotion>(
      "SELECT * FROM cashback_promotions WHERE id = $1 FOR UPDATE",
      [id],
      tx,
    );
    if (!promo) throw new Error("Promoção de cashback não encontrada.");
    await rows("UPDATE cashback_promotions SET active = $2 WHERE id = $1", [id, active], tx);
    await audit(tx, actor.id, "cashback_promotion", id, active ? "cashback.activated" : "cashback.paused");
  });
}

/**
 * Links or unlinks a batch of products to a cashback promotion.
 */
export async function assignProductsCashback(actor: User, promotionId: string | null, productIds: string[]) {
  assertPermission(actor, "pricing");
  const uniqueIds = [...new Set(productIds)];
  if (!uniqueIds.length || uniqueIds.length > 100) {
    throw new Error("Selecione ao menos uma peça (máximo 100 por vez).");
  }

  return (await database()).transaction(async (tx) => {
    if (promotionId) {
      const promo = await one<CashbackPromotion>(
        "SELECT id, name FROM cashback_promotions WHERE id = $1",
        [promotionId],
        tx,
      );
      if (!promo) throw new Error("Promoção de cashback não encontrada.");
    }
    const updated = await rows<{ id: string }>(
      "UPDATE products SET cashback_promotion_id = $1 WHERE id = ANY($2::uuid[]) RETURNING id",
      [promotionId, uniqueIds],
      tx,
    );
    await audit(tx, actor.id, "cashback_promotion", promotionId ?? uniqueIds[0], "cashback.assigned", {
      promotionId,
      count: updated.length,
    });
    return updated.length;
  });
}
