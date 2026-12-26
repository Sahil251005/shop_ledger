export type Role = "owner" | "customer";
export type Lang = "en" | "mr";
export type Theme = "light" | "dark";
export type PaymentStatus = "paid" | "unpaid" | "partial";
export type PaymentMode = "cash" | "upi" | "card" | "other";
export type StoreType =
  | "general"
  | "grocery"
  | "clothing"
  | "electronics"
  | "pharmacy"
  | "salon"
  | "restaurant"
  | "hardware"
  | "stationery";

export interface Profile {
  id: string;
  role: Role;
  full_name: string | null;
  phone: string | null;
  created_at: string;
}

export interface ShopSettings {
  id: string;
  owner_id: string | null;
  shop_name: string;
  upi_id: string;
  phone: string;
  bill_prefix: string;
  default_lang: Lang;
  store_type?: StoreType;
  updated_at: string;
}

export interface Customer {
  id: string;
  user_id: string | null;
  name: string;
  phone: string | null;
  notes: string | null;
  client_sync_id: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  category?: string;
  image_url: string | null;
  usage_instructions: string | null;
  is_active: boolean;
  client_sync_id: string;
  created_at: string;
  updated_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  label: string;
  unit?: string;
  barcode?: string | null;
  price: number;
  buying_price: number;
  stock_qty: number;
  client_sync_id: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string | null;
  expense_date: string;
  profit_before: number | null;
  profit_after: number | null;
  client_sync_id: string;
  updated_at: string;
}

export interface PurchaseHistory {
  id: string;
  product_id: string;
  variant_id: string | null;
  qty_added: number;
  unit_cost: number;
  supplier_note: string | null;
  purchased_at: string;
  client_sync_id: string;
}

export interface Bill {
  id: string;
  bill_number: string;
  customer_id: string | null;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  payment_status: PaymentStatus;
  created_at: string;
  client_sync_id: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_label: string | null;
  qty: number;
  unit_price: number;
  line_total: number;
  client_sync_id: string;
}

export interface PaymentHistory {
  id: string;
  bill_id: string | null;
  customer_id: string | null;
  amount: number;
  payment_mode: PaymentMode;
  paid_at: string;
  note: string | null;
  client_sync_id: string;
}

export interface CustomerNote {
  id: string;
  customer_id: string;
  note: string;
  follow_up_date: string | null;
  created_at: string;
  client_sync_id: string;
}

export type SyncTable =
  | "customers"
  | "products"
  | "product_variants"
  | "purchase_history"
  | "bills"
  | "bill_items"
  | "payment_history"
  | "customer_notes"
  | "expenses";

export interface SyncQueueItem {
  id?: number;
  table: SyncTable;
  client_sync_id: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface CartLine {
  key: string;
  product: Product;
  variant: ProductVariant;
  qty: number;
}

export interface LocalSession {
  userId: string;
  email: string;
  role: Role;
  full_name: string;
  offline: boolean;
}
