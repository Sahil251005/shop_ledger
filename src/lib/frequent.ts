import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";
import type { ProductVariant } from "../lib/types";

export interface FrequentItem {
  productName: string;
  variant: ProductVariant | null;
  totalQty: number;
}

export function useFrequentItem(): FrequentItem | null | undefined {
  return useLiveQuery(async () => {
    const [items, variants] = await Promise.all([
      db.bill_items.toArray(),
      db.product_variants.toArray(),
    ]);
    if (!items.length) return null;
    const vMap = new Map(variants.map((v) => [v.id, v]));
    const counts = new Map<string, { name: string; variantId: string | null; qty: number }>();
    for (const it of items) {
      const key = `${it.product_id}_${it.variant_id ?? "none"}`;
      const cur = counts.get(key) ?? {
        name: it.product_name,
        variantId: it.variant_id,
        qty: 0,
      };
      cur.qty += it.qty;
      counts.set(key, cur);
    }
    let top: { name: string; variantId: string | null; qty: number } | null = null;
    for (const entry of counts.values()) {
      if (!top || entry.qty > top.qty) {
        top = entry;
      }
    }
    if (!top) return null;
    const variant = top.variantId ? vMap.get(top.variantId) ?? null : null;
    return {
      productName: top.name,
      variant,
      totalQty: top.qty,
    };
  }, []);
}
