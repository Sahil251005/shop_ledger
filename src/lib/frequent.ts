import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import type { Product, ProductVariant } from "./types";

export interface FrequentItem {
  productId: string;
  productName: string;
  variant: ProductVariant;
  product: Product | null;
  totalQty: number;
}

export function useFrequentItems(): FrequentItem[] | undefined {
  return useLiveQuery(async () => {
    const [items, variants, products] = await Promise.all([
      db.bill_items.toArray(),
      db.product_variants.toArray(),
      db.products.toArray(),
    ]);
    const vMap = new Map(variants.map((v) => [v.id, v]));
    const pMap = new Map(products.map((p) => [p.id, p]));
    const counts = new Map<
      string,
      { productId: string; name: string; variantId: string; qty: number }
    >();

    for (const it of items) {
      if (!it.variant_id || !it.product_id) continue;
      const key = it.variant_id;
      const cur = counts.get(key) ?? {
        productId: it.product_id,
        name: it.product_name,
        variantId: it.variant_id,
        qty: 0,
      };
      cur.qty += it.qty;
      counts.set(key, cur);
    }

    const list = Array.from(counts.values()).sort((a, b) => b.qty - a.qty);
    const top5 = list.slice(0, 5);

    const result: FrequentItem[] = [];
    for (const entry of top5) {
      const variant = vMap.get(entry.variantId);
      if (!variant) continue;
      result.push({
        productId: entry.productId,
        productName: entry.name,
        variant,
        product: pMap.get(entry.productId) ?? null,
        totalQty: entry.qty,
      });
    }

    if (result.length === 0) {
      // Fallback to active variants with stock if no bill history yet
      for (const v of variants.slice(0, 5)) {
        const prod = pMap.get(v.product_id);
        if (prod) {
          result.push({
            productId: prod.id,
            productName: prod.name,
            variant: v,
            product: prod,
            totalQty: 0,
          });
        }
      }
    }

    return result;
  }, []);
}
