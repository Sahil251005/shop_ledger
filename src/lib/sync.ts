import { supabase, PRODUCT_BUCKET } from "./supabase";
import { db, getMeta } from "./db";
import type { SyncQueueItem, SyncTable } from "./types";
import { nowISO, uid } from "./utils";

export const SYNC_ORDER: SyncTable[] = [
  "customers",
  "products",
  "product_variants",
  "purchase_history",
  "bills",
  "bill_items",
  "payment_history",
  "customer_notes",
  "expenses",
];

export type SyncState = {
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSyncedAt: string | null;
  lastError: string | null;
};

type Listener = (s: SyncState) => void;

class SyncManager {
  state: SyncState = {
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    syncing: false,
    pending: 0,
    lastSyncedAt: null,
    lastError: null,
  };
  private listeners = new Set<Listener>();
  private running = false;
  private rerun = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snapshot = { ...this.state };
    this.listeners.forEach((l) => l(snapshot));
  }

  async refreshPending() {
    const count = await db.sync_queue.count();
    if (count !== this.state.pending) {
      this.state.pending = count;
      this.emit();
    }
    return count;
  }

  setOnline(online: boolean) {
    this.state.online = online;
    this.emit();
    if (online) void this.flush();
  }

  start() {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 15000);
  }

  private async tick() {
    // navigator.onLine can flip back to true without us seeing an "online"
    // event (e.g. after a transient server error), so trust it on every tick.
    if (typeof navigator !== "undefined" && navigator.onLine) {
      this.state.online = true;
    }
    const pending = await this.refreshPending();
    if (this.state.online && (pending > 0 || this.rerun)) {
      void this.flush();
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async uploadProductImage(item: SyncQueueItem): Promise<Record<string, unknown>> {
    const payload = { ...item.payload };
    const image = payload.image_url as string | null | undefined;
    if (!image || (!image.startsWith("data:") && !image.startsWith("blob:"))) {
      return payload;
    }
    if (image.startsWith("data:image/svg")) {
      payload.image_url = null;
      return payload;
    }
    try {
      const resp = await fetch(image);
      const blob = await resp.blob();
      const ext = blob.type.includes("png") ? "png" : "jpg";
      const path = `${payload.id}/${uid()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(PRODUCT_BUCKET)
        .upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: true });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(path);
      if (data?.publicUrl) {
        payload.image_url = data.publicUrl;
        await db.products.update(payload.id as string, { image_url: data.publicUrl });
      }
    } catch {
      // Keep the local data URL for offline display but never push it to Postgres.
      payload.image_url = null;
    }
    return payload;
  }

  private async upsertWithSchemaFallback(
    table: SyncTable,
    payload: Record<string, unknown>,
  ): Promise<{ error: { message?: string; code?: string; status?: number } | null }> {
    const working = { ...payload };
    for (let attempt = 0; attempt < 10; attempt++) {
      const { error } = await supabase
        .from(table)
        .upsert(working, { onConflict: "client_sync_id" });
      if (!error) return { error: null };
      const column = unknownColumn(error, working);
      if (!column || !(column in working)) return { error };
      // The server has an older schema (or a stale PostgREST cache). Drop the
      // offending column and retry so sync keeps working instead of jamming.
      console.warn(`sync: server is missing column "${column}" on ${table}; retrying without it`);
      delete working[column];
    }
    return { error: { message: "Too many unknown columns" } };
  }

  async flush(): Promise<void> {
    if (this.running) {
      // Something was queued while a flush is in flight — make sure we run
      // once more as soon as the current pass finishes.
      this.rerun = true;
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.state.online = false;
      this.emit();
      return;
    }
    this.running = true;
    this.state.syncing = true;
    this.state.lastError = null;
    this.emit();

    let retryLater = false;

    try {
      // Ignore queue rows for tables we don't know how to sync (e.g. left over
      // from an older version) — otherwise they would keep pending forever.
      const knownTables = new Set<string>(SYNC_ORDER);
      const allQueued = await db.sync_queue.toArray();
      for (const q of allQueued) {
        if (!knownTables.has(q.table) && q.id != null) {
          console.warn(`sync: dropping queued row for unknown table "${q.table}"`);
          await db.sync_queue.delete(q.id);
        }
      }

      for (const table of SYNC_ORDER) {
        const batch = await db.sync_queue.where("table").equals(table).sortBy("id");
        for (const item of batch) {
          let payload =
            table === "products" ? await this.uploadProductImage(item) : { ...item.payload };
          payload = stripUndefined(payload);

          const { error } = await this.upsertWithSchemaFallback(table, payload);
          if (error) {
            console.warn(`sync error ${table}:`, error.message, payload);
            this.state.lastError = error.message ?? "Sync error";
            if (isRetryableError(error)) {
              // Transient (network, server down, auth refresh). Keep the item
              // and try again on the next online event/tick.
              if (isNetworkError(error.message ?? "")) this.state.online = false;
              retryLater = true;
              break;
            }
            // Permanent error (constraint, RLS, bad data, missing column):
            // retrying the same payload will never succeed, so drop this row
            // instead of leaving "changes waiting" forever.
            console.warn(`sync: dropping un-syncable row for ${table}:`, error.message);
            if (item.id != null) await db.sync_queue.delete(item.id);
            continue;
          }
          if (item.id != null) await db.sync_queue.delete(item.id);
        }
        if (retryLater) break;
      }
    } catch (err) {
      retryLater = true;
      this.state.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.running = false;
      this.state.syncing = false;
      const pending = await this.refreshPending();
      if (pending === 0) {
        this.state.lastError = null;
        this.state.lastSyncedAt = nowISO();
        if (typeof navigator === "undefined" || navigator.onLine) this.state.online = true;
      } else if (!retryLater && (typeof navigator === "undefined" || navigator.onLine)) {
        this.state.online = true;
      }
      this.emit();

      if (this.rerun) {
        this.rerun = false;
        setTimeout(() => void this.flush(), 60);
      } else if (!retryLater && pending > 0 && this.state.online) {
        // New rows were queued after this pass read their table; pick them up.
        setTimeout(() => void this.flush(), 120);
      }
    }
  }

  async pullOwnerData(userId?: string): Promise<void> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      // If online and queue is empty, ensure local DB reflects remote server state cleanly
      const qCount = await db.sync_queue.count();
      if (qCount === 0 && userId) {
        // clear old local records before pulling fresh owner data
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
        ]);
      }
      const queued = await db.sync_queue.toArray();
      const pendingByTable = new Map<SyncTable, Set<string>>();
      for (const q of queued) {
        const set = pendingByTable.get(q.table) ?? new Set<string>();
        set.add(q.client_sync_id);
        if (typeof q.payload?.id === "string") set.add(q.payload.id);
        pendingByTable.set(q.table, set);
      }

      const tables: SyncTable[] = [...SYNC_ORDER];
      for (const table of tables) {
        const { data, error } = await supabase.from(table).select("*").limit(5000);
        if (error || !data) continue;
        const tableRef = db.table(table);
        const pendingIds = pendingByTable.get(table);
        const rows = (data as Record<string, unknown>[])
          .filter((r) => {
            if (!r.client_sync_id) return false;
            if (pendingIds?.has(r.client_sync_id as string)) return false;
            if (pendingIds?.has(r.id as string)) return false;
            return true;
          })
          .map((r) => normalizePulledRow(table, r));
        if (rows.length) await tableRef.bulkPut(rows);
      }

      // Keep local bill_seq at or above the highest pulled bill number suffix.
      const pulledBills = await db.bills.toArray();
      let maxSeq = (await getMeta<number>("bill_seq")) ?? 0;
      for (const b of pulledBills) {
        const m = /-(\d+)$/.exec(b.bill_number);
        if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
      }
      await db.meta.put({ key: "bill_seq", value: maxSeq });

      let settingsQuery = supabase.from("shop_settings").select("*");
      if (userId) settingsQuery = settingsQuery.eq("owner_id", userId);
      const { data: settings } = await settingsQuery.limit(1);
      if (settings && settings[0]) await db.shop_settings.put(settings[0]);
      await db.meta.put({ key: "last_pull", value: nowISO() });
    } catch (err) {
      console.warn("pull failed", err);
    }
  }

  async pullCustomerData(userId: string): Promise<void> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      try {
        await supabase.rpc("claim_customer_account");
      } catch {
        /* claim is best-effort */
      }
      // Customer needs the shop owner's settings (shop name, UPI, QR).
      try {
        const { data: shopSettings } = await supabase
          .from("shop_settings")
          .select("*")
          .not("owner_id", "is", null)
          .limit(1);
        if (shopSettings && shopSettings[0]) {
          await db.shop_settings.put(shopSettings[0]);
        }
      } catch {
        /* best-effort */
      }
      const { data: customers } = await supabase
        .from("customers")
        .select("*")
        .eq("user_id", userId);
      const customerIds = (customers ?? []).map((c) => c.id);
      if (!customerIds.length) return;
      await db.customers.bulkPut(customers ?? []);
      const { data: bills } = await supabase
        .from("bills")
        .select("*")
        .in("customer_id", customerIds)
        .order("created_at", { ascending: false });
      if (bills?.length) {
        await db.bills.bulkPut(
          bills.map((b) => normalizePulledRow("bills", b as Record<string, unknown>)) as never,
        );
        const billIds = bills.map((b) => b.id);
        const { data: items } = await supabase
          .from("bill_items")
          .select("*")
          .in("bill_id", billIds);
        if (items?.length) {
          await db.bill_items.bulkPut(
            items.map((it) => normalizePulledRow("bill_items", it as Record<string, unknown>)) as never,
          );
        }
      }
      const { data: payments } = await supabase
        .from("payment_history")
        .select("*")
        .in("customer_id", customerIds);
      if (payments?.length) {
        await db.payment_history.bulkPut(
          payments.map((p) => normalizePulledRow("payment_history", p as Record<string, unknown>)) as never,
        );
      }
    } catch (err) {
      console.warn("customer pull failed", err);
    }
  }
}

const NUMERIC_FIELDS: Partial<Record<SyncTable, string[]>> = {
  product_variants: ["price", "buying_price", "stock_qty"],
  purchase_history: ["qty_added", "unit_cost"],
  bills: ["subtotal", "discount_amount", "total_amount", "paid_amount"],
  bill_items: ["qty", "unit_price", "line_total"],
  payment_history: ["amount"],
  expenses: ["amount", "profit_before", "profit_after"],
};

function normalizePulledRow(
  table: SyncTable,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const fields = NUMERIC_FIELDS[table];
  if (!fields) return row;
  const out = { ...row };
  for (const k of fields) {
    if (out[k] != null) out[k] = Number(out[k]) || 0;
  }
  return out;
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function isNetworkError(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes("failed to fetch") ||
    m.includes("network") ||
    m.includes("timeout") ||
    m.includes("fetch")
  );
}

type SyncErrorLike = { message?: string; code?: string; status?: number };

function isRetryableError(error: SyncErrorLike): boolean {
  const msg = (error.message ?? "").toLowerCase();
  if (isNetworkError(msg)) return true;
  if (typeof error.status === "number" && (error.status >= 500 || error.status === 429 || error.status === 408)) {
    return true;
  }
  if (error.code && ["57014", "53300", "57P01", "08006", "08003"].includes(error.code)) return true;
  if (msg.includes("jwt") || msg.includes("token is expired") || msg.includes("timed out")) return true;
  return false;
}

/**
 * PostgREST reports a column the server doesn't know about as either
 * "Could not find the 'x' column of 'y' in the schema cache" (PGRST204) or
 * "column \"x\" of relation \"y\" does not exist". Return that column name.
 */
function unknownColumn(
  error: SyncErrorLike,
  payload: Record<string, unknown>,
): string | null {
  const msg = error.message ?? "";
  const m1 = /could not find the '([^']+)' column/i.exec(msg);
  if (m1) return m1[1];
  const m2 = /column "?([a-z0-9_]+)"? .*does not exist/i.exec(msg);
  if (m2) return m2[1];
  if (error.code === "PGRST204" || /schema cache/i.test(msg)) {
    for (const c of ["category", "unit", "barcode", "store_type", "buying_price", "profit_before", "profit_after"]) {
      if (c in payload) return c;
    }
  }
  return null;
}

export const syncManager = new SyncManager();

export async function getLastPull(): Promise<string | null> {
  return (await getMeta<string>("last_pull")) ?? null;
}
