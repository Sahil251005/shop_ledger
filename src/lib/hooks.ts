import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";
import type {
  Bill,
  BillItem,
  Customer,
  CustomerNote,
  Expense,
  PaymentHistory,
  Product,
  ProductVariant,
  PurchaseHistory,
} from "../lib/types";
import { round2 } from "../lib/utils";
import { groupCustomers } from "./dedupe";

export interface ProductWithVariants extends Product {
  variants: ProductVariant[];
  totalStock: number;
}

export function useProducts(): ProductWithVariants[] | undefined {
  return useLiveQuery(async () => {
    const [products, variants] = await Promise.all([
      db.products.toArray(),
      db.product_variants.toArray(),
    ]);
    const byProduct = new Map<string, ProductVariant[]>();
    for (const v of variants) {
      const list = byProduct.get(v.product_id) ?? [];
      list.push(v);
      byProduct.set(v.product_id, list);
    }
    return products
      .map((p) => {
        const vs = (byProduct.get(p.id) ?? []).sort((a, b) =>
          a.label.localeCompare(b.label, undefined, { numeric: true }),
        );
        return {
          ...p,
          variants: vs,
          totalStock: vs.reduce((s, v) => s + v.stock_qty, 0),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, []);
}

export function useCustomers(): Customer[] | undefined {
  return useLiveQuery(async () => {
    const list = await db.customers.toArray();
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, []);
}

export interface CustomerBalance {
  customer: Customer;
  customerIds: string[];
  billed: number;
  paid: number;
  due: number;
  monthlyBilled: number;
  monthlyPaid: number;
  billCount: number;
  lastActivity: string | null;
}

export function useCustomerBalances(): CustomerBalance[] | undefined {
  return useLiveQuery(async () => {
    const [customers, bills, payments] = await Promise.all([
      db.customers.toArray(),
      db.bills.toArray(),
      db.payment_history.toArray(),
    ]);
    const now = new Date();
    return groupCustomers(customers)
      .map((group) => {
        const ids = new Set(group.ids);
        const c = group.primary;
        const cb = bills.filter((b) => b.customer_id && ids.has(b.customer_id));
        const cp = payments.filter((p) => p.customer_id && ids.has(p.customer_id));
        const billed = round2(cb.reduce((s, b) => s + b.total_amount, 0));
        const paid = round2(cp.reduce((s, p) => s + p.amount, 0));
        const monthlyBills = cb.filter((b) => {
          const d = new Date(b.created_at);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
        const monthlyPayments = cp.filter((p) => {
          const d = new Date(p.paid_at);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
        const dates = [...cb.map((b) => b.created_at), ...cp.map((p) => p.paid_at)].sort();
        return {
          customer: c,
          customerIds: group.ids,
          billed,
          paid,
          due: round2(Math.max(0, billed - paid)),
          monthlyBilled: round2(monthlyBills.reduce((s, b) => s + b.total_amount, 0)),
          monthlyPaid: round2(monthlyPayments.reduce((s, p) => s + p.amount, 0)),
          billCount: cb.length,
          lastActivity: dates.length ? dates[dates.length - 1] : null,
        };
      })
      .sort((a, b) => b.due - a.due || a.customer.name.localeCompare(b.customer.name));
  }, []);
}

export interface BillWithItems extends Bill {
  items: BillItem[];
  customer: Customer | null;
  payments: PaymentHistory[];
  due: number;
}

export function useBills(): BillWithItems[] | undefined {
  return useLiveQuery(async () => {
    const [bills, items, customers, payments] = await Promise.all([
      db.bills.toArray(),
      db.bill_items.toArray(),
      db.customers.toArray(),
      db.payment_history.toArray(),
    ]);
    const custMap = new Map(customers.map((c) => [c.id, c]));
    const itemsByBill = new Map<string, BillItem[]>();
    for (const it of items) {
      const list = itemsByBill.get(it.bill_id) ?? [];
      list.push(it);
      itemsByBill.set(it.bill_id, list);
    }
    const payByBill = new Map<string, PaymentHistory[]>();
    for (const p of payments) {
      if (!p.bill_id) continue;
      const list = payByBill.get(p.bill_id) ?? [];
      list.push(p);
      payByBill.set(p.bill_id, list);
    }
    return bills
      .map((b) => ({
        ...b,
        items: itemsByBill.get(b.id) ?? [],
        customer: b.customer_id ? custMap.get(b.customer_id) ?? null : null,
        payments: payByBill.get(b.id) ?? [],
        due: round2(Math.max(0, b.total_amount - b.paid_amount)),
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, []);
}

export function useCustomerNotes(customerIds: string[]): CustomerNote[] | undefined {
  const key = customerIds.join(",");
  return useLiveQuery(async () => {
    if (!customerIds.length) return [];
    const notes = await db.customer_notes.where("customer_id").anyOf(customerIds).toArray();
    return notes.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [key]);
}

export function useCustomerPayments(customerIds: string[]): PaymentHistory[] | undefined {
  const key = customerIds.join(",");
  return useLiveQuery(async () => {
    if (!customerIds.length) return [];
    const payments = await db.payment_history
      .where("customer_id")
      .anyOf(customerIds)
      .toArray();
    return payments.sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  }, [key]);
}

export function useCustomerBills(customerIds: string[]): Bill[] | undefined {
  const key = customerIds.join(",");
  return useLiveQuery(async () => {
    if (!customerIds.length) return [];
    const bills = await db.bills.where("customer_id").anyOf(customerIds).toArray();
    return bills.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [key]);
}

export interface PurchaseWithProduct extends PurchaseHistory {
  productName: string;
  variantLabel: string | null;
}

export function usePurchases(): PurchaseWithProduct[] | undefined {
  return useLiveQuery(async () => {
    const [purchases, products, variants] = await Promise.all([
      db.purchase_history.toArray(),
      db.products.toArray(),
      db.product_variants.toArray(),
    ]);
    const pMap = new Map(products.map((p) => [p.id, p.name]));
    const vMap = new Map(variants.map((v) => [v.id, v.label]));
    return purchases
      .map((p) => ({
        ...p,
        productName: pMap.get(p.product_id) ?? "Unknown",
        variantLabel: p.variant_id ? vMap.get(p.variant_id) ?? null : null,
      }))
      .sort((a, b) => b.purchased_at.localeCompare(a.purchased_at));
  }, []);
}

export function useTodayStats() {
  return useLiveQuery(async () => {
    const [bills, payments] = await Promise.all([db.bills.toArray(), db.payment_history.toArray()]);
    const today = new Date().toISOString().slice(0, 10);
    const todayBills = bills.filter((b) => b.created_at.slice(0, 10) === today);
    const todaySales = round2(todayBills.reduce((s, b) => s + b.total_amount, 0));
    const todayCollected = round2(
      payments
        .filter((p) => p.paid_at.slice(0, 10) === today)
        .reduce((s, p) => s + p.amount, 0),
    );
    const totalBilled = round2(bills.reduce((s, b) => s + b.total_amount, 0));
    const totalPaid = round2(payments.reduce((s, p) => s + p.amount, 0));
    return {
      todaySales,
      todayCollected,
      todayBillCount: todayBills.length,
      pendingUdhar: round2(Math.max(0, totalBilled - totalPaid)),
      totalBilled,
      totalPaid,
      billCount: bills.length,
    };
  }, []);
}

export function useExpenses(): Expense[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.expenses.toArray();
    return rows.sort(
      (a, b) =>
        b.expense_date.localeCompare(a.expense_date) ||
        b.updated_at.localeCompare(a.updated_at),
    );
  }, []);
}

export function useVariantCosts(): Map<string, number> | undefined {
  return useLiveQuery(async () => {
    const variants = await db.product_variants.toArray();
    return new Map(variants.map((v) => [v.id, v.buying_price ?? 0]));
  }, []);
}
