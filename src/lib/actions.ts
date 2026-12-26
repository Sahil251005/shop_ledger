import { db, nextBillNumber, queueUpsert } from "./db";
import { supabase } from "./supabase";
import { syncManager } from "./sync";
import type {
  Bill,
  BillItem,
  CartLine,
  Customer,
  Expense,
  PaymentHistory,
  PaymentMode,
  PaymentStatus,
  Product,
  ProductVariant,
  PurchaseHistory,
  ShopSettings,
} from "./types";
import { nowISO, round2, uid } from "./utils";
import { normalizePhone } from "./dedupe";

async function notifyQueued(): Promise<void> {
  await syncManager.refreshPending();
  if (typeof navigator === "undefined" || navigator.onLine) {
    void syncManager.flush();
  }
}

export interface SaveBillInput {
  settings: ShopSettings;
  customerId: string | null;
  lines: CartLine[];
  discount: number;
  paidAmount: number;
  paymentMode: PaymentMode;
}

export async function saveBill(input: SaveBillInput): Promise<Bill> {
  const { settings, customerId, lines, discount, paidAmount, paymentMode } = input;
  const subtotal = round2(lines.reduce((s, l) => s + l.variant.price * l.qty, 0));
  const safeDiscount = round2(Math.min(Math.max(0, discount), subtotal));
  const total = round2(Math.max(0, subtotal - safeDiscount));
  const paid = round2(Math.max(0, Math.min(paidAmount, total)));
  const status: PaymentStatus =
    paid >= total ? "paid" : paid > 0 ? "partial" : "unpaid";

  const billId = uid();
  const billNumber = await nextBillNumber(settings.bill_prefix);
  const createdAt = nowISO();
  const client_sync_id = uid();

  const bill: Bill = {
    id: billId,
    bill_number: billNumber,
    customer_id: customerId,
    subtotal,
    discount_amount: safeDiscount,
    total_amount: total,
    paid_amount: paid,
    payment_status: status,
    created_at: createdAt,
    client_sync_id,
  };

  const items: BillItem[] = lines.map((l) => ({
    id: uid(),
    bill_id: billId,
    product_id: l.product.id,
    variant_id: l.variant.id,
    product_name: l.product.name,
    variant_label: l.variant.label,
    qty: l.qty,
    unit_price: l.variant.price,
    line_total: round2(l.variant.price * l.qty),
    client_sync_id: uid(),
  }));

  const payments: PaymentHistory[] = [];
  if (paid > 0) {
    payments.push({
      id: uid(),
      bill_id: billId,
      customer_id: customerId,
      amount: paid,
      payment_mode: paymentMode,
      paid_at: createdAt,
      note: null,
      client_sync_id: uid(),
    });
  }

  await db.transaction(
    "rw",
    [db.bills, db.bill_items, db.payment_history, db.product_variants, db.sync_queue],
    async () => {
      await db.bills.put(bill);
      await db.bill_items.bulkPut(items);
      if (payments.length) await db.payment_history.bulkPut(payments);
      for (const l of lines) {
        const next = Math.max(0, l.variant.stock_qty - l.qty);
        await db.product_variants.update(l.variant.id, {
          stock_qty: next,
          updated_at: nowISO(),
        });
        const updated = await db.product_variants.get(l.variant.id);
        if (updated) await queueUpsert("product_variants", { ...updated });
      }
      await queueUpsert("bills", { ...bill });
      for (const it of items) await queueUpsert("bill_items", { ...it });
      for (const p of payments) await queueUpsert("payment_history", { ...p });
    },
  );

  void notifyQueued();
  return bill;
}

export async function deleteBill(billId: string): Promise<void> {
  const bill = await db.bills.get(billId);
  if (!bill) return;
  const items = await db.bill_items.where("bill_id").equals(billId).toArray();
  await db.transaction(
    "rw",
    [db.bills, db.bill_items, db.payment_history, db.product_variants],
    async () => {
      for (const it of items) {
        if (!it.variant_id) continue;
        const variant = await db.product_variants.get(it.variant_id);
        if (variant) {
          await db.product_variants.update(variant.id, {
            stock_qty: variant.stock_qty + it.qty,
            updated_at: nowISO(),
          });
        }
      }
      await db.bill_items.where("bill_id").equals(billId).delete();
      await db.payment_history.where("bill_id").equals(billId).delete();
      await db.bills.delete(billId);
    },
  );
  try {
    await supabase.from("bills").delete().eq("id", billId);
    await supabase.from("bill_items").delete().eq("bill_id", billId);
  } catch {
    /* offline: local removal is authoritative for this device */
  }
}

export interface CustomerInput {
  name: string;
  phone: string;
  notes: string;
  userId?: string | null;
}

export async function saveCustomer(
  input: CustomerInput,
  existingId?: string,
): Promise<Customer> {
  const now = nowISO();
  let targetId = existingId;
  // Reuse an existing record with the same phone number instead of creating a
  // duplicate customer (two rows for one person splits their bills).
  if (!targetId && input.phone.trim()) {
    const norm = normalizePhone(input.phone);
    const match = (await db.customers.toArray()).find(
      (c) => normalizePhone(c.phone) === norm,
    );
    if (match) targetId = match.id;
  }
  const existing = targetId ? await db.customers.get(targetId) : undefined;
  const customer: Customer = existing
    ? {
        ...existing,
        name: input.name,
        phone: input.phone || null,
        notes: input.notes || null,
        user_id: input.userId ?? existing.user_id,
        updated_at: now,
      }
    : {
        id: uid(),
        user_id: input.userId ?? null,
        name: input.name,
        phone: input.phone || null,
        notes: input.notes || null,
        client_sync_id: uid(),
        created_at: now,
        updated_at: now,
      };
  await db.transaction("rw", [db.customers, db.sync_queue], async () => {
    await db.customers.put(customer);
    await queueUpsert("customers", { ...customer });
  });
  void notifyQueued();
  return customer;
}

export interface ProductInput {
  name: string;
  category: string;
  image_url: string | null;
  usage_instructions: string;
  is_active: boolean;
    variants: Array<{
      id?: string;
      label: string;
      unit: string;
      barcode?: string | null;
      price: number;
      buying_price: number;
      stock_qty: number;
    }>;
}

export async function saveProduct(
  input: ProductInput,
  existingId?: string,
): Promise<Product> {
  const now = nowISO();
  const existing = existingId ? await db.products.get(existingId) : undefined;
  const product: Product = existing
    ? {
        ...existing,
        name: input.name,
        category: input.category.trim() || "General",
        image_url: input.image_url,
        usage_instructions: input.usage_instructions || null,
        is_active: input.is_active,
        updated_at: now,
      }
    : {
        id: uid(),
        name: input.name,
        category: input.category.trim() || "General",
        image_url: input.image_url,
        usage_instructions: input.usage_instructions || null,
        is_active: input.is_active,
        client_sync_id: uid(),
        created_at: now,
        updated_at: now,
      };

  const savedVariants: ProductVariant[] = input.variants.map((v) => ({
    id: v.id ?? uid(),
    product_id: product.id,
    label: v.label,
    unit: v.unit || "pcs",
    barcode: v.barcode?.trim() || null,
    price: round2(v.price),
    buying_price: round2(v.buying_price),
    stock_qty: Math.max(0, Math.round(v.stock_qty)),
    client_sync_id: uid(),
    updated_at: now,
  }));

  if (existingId) {
    const existingVariants = await db.product_variants
      .where("product_id")
      .equals(existingId)
      .toArray();
    const keepIds = new Set(savedVariants.map((v) => v.id));
    for (const ev of existingVariants) {
      if (!keepIds.has(ev.id)) {
        await db.product_variants.delete(ev.id);
      }
    }
    for (const sv of savedVariants) {
      const ev = existingVariants.find((x) => x.id === sv.id);
      if (ev) sv.client_sync_id = ev.client_sync_id;
    }
  }

  await db.transaction("rw", [db.products, db.product_variants, db.sync_queue], async () => {
    await db.products.put(product);
    await db.product_variants.bulkPut(savedVariants);
    await queueUpsert("products", { ...product });
    for (const v of savedVariants) await queueUpsert("product_variants", { ...v });
  });
  void notifyQueued();
  return product;
}

export async function deleteProduct(productId: string): Promise<void> {
  await db.transaction("rw", [db.products, db.product_variants], async () => {
    await db.product_variants.where("product_id").equals(productId).delete();
    await db.products.delete(productId);
  });
  try {
    await supabase.from("products").delete().eq("id", productId);
  } catch {
    /* offline */
  }
}

export async function addPurchase(input: {
  productId: string;
  variantId: string | null;
  qty: number;
  unitCost: number;
  supplierNote: string;
}): Promise<void> {
  const purchase: PurchaseHistory = {
    id: uid(),
    product_id: input.productId,
    variant_id: input.variantId,
    qty_added: Math.max(0, Math.round(input.qty)),
    unit_cost: round2(input.unitCost),
    supplier_note: input.supplierNote || null,
    purchased_at: nowISO(),
    client_sync_id: uid(),
  };
  await db.transaction("rw", [db.purchase_history, db.product_variants, db.sync_queue], async () => {
    await db.purchase_history.put(purchase);
    if (input.variantId) {
      const variant = await db.product_variants.get(input.variantId);
      if (variant) {
        await db.product_variants.update(variant.id, {
          stock_qty: variant.stock_qty + purchase.qty_added,
          updated_at: nowISO(),
        });
        const updated = await db.product_variants.get(variant.id);
        if (updated) await queueUpsert("product_variants", { ...updated });
      }
    }
    await queueUpsert("purchase_history", { ...purchase });
  });
  void notifyQueued();
}

export async function saveExpense(input: {
  amount: number;
  category: string;
  note: string;
  date?: string;
  profitBefore?: number | null;
  profitAfter?: number | null;
}, existingId?: string): Promise<Expense> {
  const now = nowISO();
  const existing = existingId ? await db.expenses.get(existingId) : undefined;
  const expense: Expense = existing
    ? {
        ...existing,
        amount: round2(input.amount),
        category: input.category.trim() || "General",
        note: input.note.trim() || null,
        expense_date: input.date ?? existing.expense_date,
        profit_before: input.profitBefore ?? existing.profit_before,
        profit_after: input.profitAfter ?? existing.profit_after,
        updated_at: now,
      }
    : {
        id: uid(),
        amount: round2(input.amount),
        category: input.category.trim() || "General",
        note: input.note.trim() || null,
        expense_date: input.date ?? now.slice(0, 10),
        profit_before: input.profitBefore ?? null,
        profit_after: input.profitAfter ?? null,
        client_sync_id: uid(),
        updated_at: now,
      };
  await db.transaction("rw", [db.expenses, db.sync_queue], async () => {
    await db.expenses.put(expense);
    await queueUpsert("expenses", { ...expense });
  });
  void notifyQueued();
  return expense;
}

export async function deleteExpense(expenseId: string): Promise<void> {
  await db.transaction("rw", [db.expenses], async () => {
    await db.expenses.delete(expenseId);
  });
  try {
    await supabase.from("expenses").delete().eq("id", expenseId);
  } catch {
    /* offline */
  }
}

export async function setVariantStock(variantId: string, stock: number): Promise<void> {
  const variant = await db.product_variants.get(variantId);
  if (!variant) return;
  const next = Math.max(0, Math.round(stock));
  await db.transaction("rw", [db.product_variants, db.sync_queue], async () => {
    await db.product_variants.update(variantId, { stock_qty: next, updated_at: nowISO() });
    await queueUpsert("product_variants", {
      ...variant,
      stock_qty: next,
      updated_at: nowISO(),
    });
  });
  void notifyQueued();
}

export async function recordPayment(input: {
  billId: string | null;
  customerId: string | null;
  amount: number;
  mode: PaymentMode;
  note?: string;
}): Promise<void> {
  const payment: PaymentHistory = {
    id: uid(),
    bill_id: input.billId,
    customer_id: input.customerId,
    amount: round2(Math.max(0, input.amount)),
    payment_mode: input.mode,
    paid_at: nowISO(),
    note: input.note ?? null,
    client_sync_id: uid(),
  };
  await db.transaction("rw", [db.payment_history, db.bills, db.sync_queue], async () => {
    await db.payment_history.put(payment);

    const settle = async (bill: Bill, delta: number) => {
      const paid = round2(Math.min(bill.total_amount, bill.paid_amount + delta));
      const status: PaymentStatus =
        paid >= bill.total_amount ? "paid" : paid > 0 ? "partial" : "unpaid";
      await db.bills.update(bill.id, { paid_amount: paid, payment_status: status });
      const updated = await db.bills.get(bill.id);
      if (updated) await queueUpsert("bills", { ...updated });
    };

    if (input.billId) {
      const bill = await db.bills.get(input.billId);
      if (bill) await settle(bill, payment.amount);
    } else if (input.customerId) {
      let remaining = payment.amount;
      const bills = (
        await db.bills.where("customer_id").equals(input.customerId).toArray()
      )
        .filter((b) => b.paid_amount < b.total_amount)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      for (const bill of bills) {
        if (remaining <= 0) break;
        const gap = round2(bill.total_amount - bill.paid_amount);
        const delta = Math.min(gap, remaining);
        await settle(bill, delta);
        remaining = round2(remaining - delta);
      }
    }
    await queueUpsert("payment_history", { ...payment });
  });
  void notifyQueued();
}

export async function addCustomerNote(input: {
  customerId: string;
  note: string;
  followUpDate: string | null;
}): Promise<void> {
  const note = {
    id: uid(),
    customer_id: input.customerId,
    note: input.note,
    follow_up_date: input.followUpDate,
    created_at: nowISO(),
    client_sync_id: uid(),
  };
  await db.transaction("rw", [db.customer_notes, db.sync_queue], async () => {
    await db.customer_notes.put(note);
    await queueUpsert("customer_notes", { ...note });
  });
  void notifyQueued();
}

export async function updateCustomerNotesField(customerId: string, notes: string): Promise<void> {
  await db.transaction("rw", [db.customers, db.sync_queue], async () => {
    await db.customers.update(customerId, { notes, updated_at: nowISO() });
    const c = await db.customers.get(customerId);
    if (c) await queueUpsert("customers", { ...c });
  });
  void notifyQueued();
}
