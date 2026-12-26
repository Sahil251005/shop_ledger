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

const MAX_ITEMS = 5;

export function useFrequentItems(): FrequentItem[] | undefined {
  return useLiveQuery(async () => {
    const [items, variants, products] = await Promise.all([
      db.bill_items.toArray(),
      db.product_variants.toArray(),
      db.products.toArray(),
    ]);
    const vMap = new Map(variants.map((v) => [v.id, v]));
    const pMap = new Map(products.map((p) => [p.id, p]));
    const counts = new Map<string, { productId: string; name: string; qty: number }>();

    for (const it of items) {
      if (!it.variant_id || !it.product_id) continue;
      const cur = counts.get(it.variant_id) ?? {
        productId: it.product_id,
        name: it.product_name,
        qty: 0,
      };
      cur.qty += it.qty;
      counts.set(it.variant_id, cur);
    }

    const result: FrequentItem[] = [];
    const seen = new Set<string>();

    const add = (variantId: string, productId: string, name: string, qty: number) => {
      if (seen.has(variantId)) return;
      const variant = vMap.get(variantId);
      if (!variant) return;
      seen.add(variantId);
      result.push({
        productId,
        productName: name,
        variant,
        product: pMap.get(productId) ?? null,
        totalQty: qty,
      });
    };

    // Newest active products that have no sales yet, most recent first.
    const fresh = variants
      .filter((v) => !counts.has(v.id) && pMap.get(v.product_id)?.is_active)
      .sort((a, b) => {
        const pa = pMap.get(a.product_id);
        const pb = pMap.get(b.product_id);
        const byCreated = (pb?.created_at ?? "").localeCompare(pa?.created_at ?? "");
        return byCreated !== 0
          ? byCreated
          : (b.updated_at ?? "").localeCompare(a.updated_at ?? "");
      });

    // Best sellers first (highest quantity sold). Reserve one slot for a
    // newly added product so it shows up before it has any sales history.
    const sellerLimit = fresh.length > 0 ? MAX_ITEMS - 1 : MAX_ITEMS;
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1].qty - a[1].qty);
    for (const [variantId, c] of ranked) {
      if (result.length >= sellerLimit) break;
      add(variantId, c.productId, c.name, c.qty);
    }

    // Fill the remaining slots with the newest products.
    for (const v of fresh) {
      if (result.length >= MAX_ITEMS) break;
      const prod = pMap.get(v.product_id);
      if (prod) add(v.id, prod.id, prod.name, 0);
    }

    return result;
  }, []);
}
