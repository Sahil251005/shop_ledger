
export async function clearLocalDatabase(): Promise<void> {
  try {
    await Promise.all([
      db.products.clear(),
      db.product_variants.clear(),
      db.customers.clear(),
      db.bills.clear(),
      db.bill_items.clear(),
      db.payment_history.clear(),
      db.purchase_history.clear(),
      db.customer_notes.clear(),
      db.expenses.clear(),
      db.sync_queue.clear(),
      db.shop_settings.clear(),
    ]);
    await db.meta.delete("demo_seeded");
    await db.meta.delete("last_pull");
  } catch (e) {
    console.error("clearLocalDatabase error:", e);
  }
}
import Dexie, { type Table } from "dexie";
import type {
  Bill,
  BillItem,
  Customer,
  CustomerNote,
  Expense,
  MetaRow,
  PaymentHistory,
  Product,
  ProductVariant,
  Profile,
  PurchaseHistory,
  ShopSettings,
  SyncQueueItem,
} from "./types";
import { nowISO, uid } from "./utils";

export const SHOP_SETTINGS_ID = "00000000-0000-0000-0000-000000000001";

class ShopLedgerDB extends Dexie {
  profiles!: Table<Profile, string>;
  shop_settings!: Table<ShopSettings, string>;
  customers!: Table<Customer, string>;
  products!: Table<Product, string>;
  product_variants!: Table<ProductVariant, string>;
  purchase_history!: Table<PurchaseHistory, string>;
  bills!: Table<Bill, string>;
  bill_items!: Table<BillItem, string>;
  payment_history!: Table<PaymentHistory, string>;
  customer_notes!: Table<CustomerNote, string>;
  expenses!: Table<Expense, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super("shop_ledger");
    this.version(1).stores({
      profiles: "id, role",
      shop_settings: "id",
      customers: "id, user_id, phone, name, client_sync_id",
      products: "id, name, is_active, client_sync_id",
      product_variants: "id, product_id, client_sync_id",
      purchase_history: "id, product_id, variant_id, purchased_at, client_sync_id",
      bills: "id, customer_id, bill_number, created_at, payment_status, client_sync_id",
      bill_items: "id, bill_id, product_id, client_sync_id",
      payment_history: "id, bill_id, customer_id, paid_at, client_sync_id",
      customer_notes: "id, customer_id, client_sync_id",
      expenses: "id, expense_date, client_sync_id",
      sync_queue: "++id, table, client_sync_id, created_at",
      meta: "key",
    });
    // v2 — multi-store support: product category + variant unit/barcode.
    this.version(2).stores({
      profiles: "id, role",
      shop_settings: "id",
      customers: "id, user_id, phone, name, client_sync_id",
      products: "id, name, category, is_active, client_sync_id",
      product_variants: "id, product_id, barcode, client_sync_id",
      purchase_history: "id, product_id, variant_id, purchased_at, client_sync_id",
      bills: "id, customer_id, bill_number, created_at, payment_status, client_sync_id",
      bill_items: "id, bill_id, product_id, client_sync_id",
      payment_history: "id, bill_id, customer_id, paid_at, client_sync_id",
      customer_notes: "id, customer_id, client_sync_id",
      expenses: "id, expense_date, client_sync_id",
      sync_queue: "++id, table, client_sync_id, created_at",
      meta: "key",
    });
  }
}

export const db = new ShopLedgerDB();

function svgThumb(name: string, bg: string, fg = "#ffffff"): string {
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" rx="28" fill="${bg}"/><text x="100" y="118" font-family="system-ui,-apple-system,sans-serif" font-size="64" font-weight="700" fill="${fg}" text-anchor="middle">${letters}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key);
  return row?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function ensureBaseData(): Promise<void> {
  // Settings are now per-owner and created when an owner signs in / signs up,
  // so there is no shared global settings row to seed here.
}

export async function seedDemoData(): Promise<void> {
  const seeded = await getMeta<boolean>("demo_seeded");
  if (seeded) return;
  const existingProducts = await db.products.count();
  if (existingProducts > 0) {
    await setMeta("demo_seeded", true);
    return;
  }

  const now = nowISO();
  const settings: ShopSettings = {
    id: SHOP_SETTINGS_ID,
    owner_id: null,
    shop_name: "Shree Sai Kirana",
    upi_id: "",
    phone: "",
    bill_prefix: "BILL",
    default_lang: "en",
    updated_at: now,
  };

  const productDefs: Array<{
    name: string;
    color: string;
    usage: string;
    variants: Array<[string, number, number]>;
  }> = [
    {
      name: "Sunflower Oil",
      color: "#16A34A",
      usage: "Store in a cool, dry place away from sunlight.",
      variants: [
        ["1 L", 140, 18],
        ["1/2 L", 72, 24],
      ],
    },
    {
      name: "Basmati Rice",
      color: "#D97706",
      usage: "Rinse lightly before cooking. Use 1 cup rice to 2 cups water.",
      variants: [
        ["5 kg", 520, 9],
        ["1 kg", 110, 22],
      ],
    },
    {
      name: "Toor Dal",
      color: "#DC2626",
      usage: "Wash and soak for 15 minutes before cooking.",
      variants: [
        ["1 kg", 165, 14],
        ["500 g", 85, 0],
      ],
    },
    {
      name: "Sugar",
      color: "#7C3AED",
      usage: "Keep sealed to avoid moisture.",
      variants: [["1 kg", 46, 30]],
    },
    {
      name: "Tea Powder",
      color: "#0F766E",
      usage: "Add one spoon per cup. Boil with milk for best taste.",
      variants: [
        ["500 g", 240, 7],
        ["250 g", 125, 12],
      ],
    },
    {
      name: "Full Cream Milk",
      color: "#2563EB",
      usage: "Refrigerate immediately. Best before 2 days.",
      variants: [["500 ml", 30, 40]],
    },
    {
      name: "Wheat Flour",
      color: "#B45309",
      usage: "Knead with water and rest for 10 minutes before rolling.",
      variants: [
        ["5 kg", 260, 11],
        ["1 kg", 55, 3],
      ],
    },
    {
      name: "Detergent Powder",
      color: "#DB2777",
      usage: "Use half a scoop for a regular wash load.",
      variants: [["1 kg", 130, 0]],
    },
  ];

  const products: Product[] = [];
  const variants: ProductVariant[] = [];
  for (const def of productDefs) {
    const productId = uid();
    products.push({
      id: productId,
      name: def.name,
      image_url: svgThumb(def.name, def.color),
      usage_instructions: def.usage,
      is_active: true,
      client_sync_id: uid(),
      created_at: now,
      updated_at: now,
    });
    for (const [label, price, stock] of def.variants) {
      variants.push({
        id: uid(),
        product_id: productId,
        label,
        price,
        buying_price: Math.round(price * 0.82),
        stock_qty: stock,
        client_sync_id: uid(),
        updated_at: now,
      });
    }
  }

  const customerDefs: Array<[string, string, string]> = [
    ["Ramesh Patil", "9822011223", "Prefers monthly settlement on the 5th."],
    ["Sunita Deshmukh", "9765432109", "Buys milk and tea every morning."],
    ["Ganesh Kulkarni", "9890012345", "Bulk rice buyer for his mess."],
    ["Ayesha Shaikh", "9700112233", "Call before delivering to the shop."],
  ];
  const customers: Customer[] = customerDefs.map(([name, phone, notes]) => ({
    id: uid(),
    user_id: null,
    name,
    phone,
    notes,
    client_sync_id: uid(),
    created_at: now,
    updated_at: now,
  }));

  const bills: Bill[] = [];
  const billItems: BillItem[] = [];
  const payments: PaymentHistory[] = [];
  const purchases: PurchaseHistory[] = [];

  const findVariant = (productName: string, label: string) => {
    const p = products.find((x) => x.name === productName)!;
    const v = variants.find((x) => x.product_id === p.id && x.label === label)!;
    return { p, v };
  };

  const makeBill = (
    customerIdx: number,
    daysAgo: number,
    lines: Array<[string, string, number]>,
    discount: number,
    paid: number,
    seq: number,
  ) => {
    const billId = uid();
    const created = new Date();
    created.setDate(created.getDate() - daysAgo);
    created.setHours(10 + (seq % 8), 15, 0, 0);
    let subtotal = 0;
    for (const [pname, label, qty] of lines) {
      const { p, v } = findVariant(pname, label);
      const lineTotal = v.price * qty;
      subtotal += lineTotal;
      billItems.push({
        id: uid(),
        bill_id: billId,
        product_id: p.id,
        variant_id: v.id,
        product_name: p.name,
        variant_label: v.label,
        qty,
        unit_price: v.price,
        line_total: lineTotal,
        client_sync_id: uid(),
      });
    }
    const total = Math.max(0, subtotal - discount);
    const status = paid >= total ? "paid" : paid > 0 ? "partial" : "unpaid";
    const cust = customers[customerIdx] ?? null;
    bills.push({
      id: billId,
      bill_number: `BILL-${String(seq).padStart(4, "0")}`,
      customer_id: cust?.id ?? null,
      subtotal,
      discount_amount: discount,
      total_amount: total,
      paid_amount: paid,
      payment_status: status,
      created_at: created.toISOString(),
      client_sync_id: uid(),
    });
    if (paid > 0) {
      payments.push({
        id: uid(),
        bill_id: billId,
        customer_id: cust?.id ?? null,
        amount: paid,
        payment_mode: seq % 3 === 0 ? "upi" : "cash",
        paid_at: created.toISOString(),
        note: null,
        client_sync_id: uid(),
      });
    }
  };

  makeBill(0, 0, [["Sunflower Oil", "1 L", 2], ["Sugar", "1 kg", 1]], 10, 300, 1);
  makeBill(1, 0, [["Full Cream Milk", "500 ml", 2], ["Tea Powder", "250 g", 1]], 0, 185, 2);
  makeBill(2, 1, [["Basmati Rice", "5 kg", 2], ["Toor Dal", "1 kg", 3]], 50, 500, 3);
  makeBill(3, 2, [["Wheat Flour", "5 kg", 1], ["Sunflower Oil", "1/2 L", 2]], 0, 0, 4);
  makeBill(0, 6, [["Toor Dal", "1 kg", 2], ["Sugar", "1 kg", 2]], 0, 422, 5);
  makeBill(2, 12, [["Basmati Rice", "1 kg", 4], ["Tea Powder", "500 g", 1]], 20, 200, 6);
  makeBill(1, 20, [["Full Cream Milk", "500 ml", 4]], 0, 120, 7);

  const notes: CustomerNote[] = [
    {
      id: uid(),
      customer_id: customers[0].id,
      note: "Promised to clear balance after salary on 5th.",
      follow_up_date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10),
      created_at: now,
      client_sync_id: uid(),
    },
    {
      id: uid(),
      customer_id: customers[3].id,
      note: "Wants home delivery on Sundays.",
      follow_up_date: null,
      created_at: now,
      client_sync_id: uid(),
    },
  ];

  for (const v of variants.slice(0, 4)) {
    purchases.push({
      id: uid(),
      product_id: v.product_id,
      variant_id: v.id,
      qty_added: 24,
      unit_cost: Math.round(v.price * 0.82),
      supplier_note: "Weekly stock from Sai Distributors",
      purchased_at: new Date(Date.now() - 5 * 864e5).toISOString(),
      client_sync_id: uid(),
    });
  }

  await db.transaction(
    "rw",
    [
      db.shop_settings,
      db.products,
      db.product_variants,
      db.customers,
      db.bills,
      db.bill_items,
      db.payment_history,
      db.purchase_history,
      db.customer_notes,
      db.meta,
    ],
    async () => {
      await db.shop_settings.put(settings);
      await db.products.bulkPut(products);
      await db.product_variants.bulkPut(variants);
      await db.customers.bulkPut(customers);
      await db.bills.bulkPut(bills);
      await db.bill_items.bulkPut(billItems);
      await db.payment_history.bulkPut(payments);
      await db.purchase_history.bulkPut(purchases);
      await db.customer_notes.bulkPut(notes);
      await db.meta.put({ key: "demo_seeded", value: true });
      await db.meta.put({ key: "bill_seq", value: 7 });
    },
  );
}

export async function queueUpsert(
  table: SyncQueueItem["table"],
  payload: Record<string, unknown> & { client_sync_id: string },
): Promise<void> {
  await db.sync_queue.add({
    table,
    client_sync_id: payload.client_sync_id,
    payload,
    created_at: nowISO(),
  });
}

export async function nextBillNumber(prefix: string): Promise<string> {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  for (let attempt = 0; attempt < 5; attempt++) {
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars[(Math.random() * chars.length) | 0];
    }
    const candidate = `${prefix}-${dateStr}-${rand}`;
    const exists = await db.bills.where("bill_number").equals(candidate).first();
    if (!exists) return candidate;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}
