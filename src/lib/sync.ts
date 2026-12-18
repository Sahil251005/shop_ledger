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
  }

  setOnline(online: boolean) {
    if (this.state.online === online) return;
    this.state.online = online;
    this.emit();
    if (online) void this.flush();
  }

  start() {
    if (this.timer) return;
    void this.refreshPending();
    void this.flush();
    this.timer = setInterval(() => {
      void this.refreshPending();
      if (this.state.online && this.state.pending > 0) void this.flush();
    }, 20000);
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

  async flush(): Promise<void> {
    if (this.running) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.state.online = false;
      this.emit();
      return;
    }
    this.running = true;
    this.state.syncing = true;
    this.state.lastError = null;
    this.emit();

    try {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) {
        this.state.lastError = "Not signed in — changes stay on this device.";
        return;
      }

      for (const table of SYNC_ORDER) {
        const batch = await db.sync_queue.where("table").equals(table).sortBy("id");
        for (const item of batch) {
          let payload =
            table === "products" ? await this.uploadProductImage(item) : { ...item.payload };
          payload = stripUndefined(payload);
          const { error } = await supabase
            .from(table)
            .upsert(payload, { onConflict: "client_sync_id" });
          if (error) {
            if (isNetworkError(error.message)) {
              this.state.online = false;
              this.state.lastError = error.message;
              throw error;
            }
            // Keep the row queued so nothing is lost; retry on the next pass.
            console.warn(`sync pending ${table}`, error.message);
            this.state.lastError = error.message;
            break;
          }
          if (item.id != null) await db.sync_queue.delete(item.id);
        }
      }
      this.state.online = true;
      if (!this.state.lastError) this.state.lastSyncedAt = nowISO();
    } catch (err) {
      this.state.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.running = false;
      this.state.syncing = false;
      await this.refreshPending();
      this.emit();
    }
  }

  async pullOwnerData(): Promise<void> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      const tables: SyncTable[] = [...SYNC_ORDER];
      for (const table of tables) {
        const { data, error } = await supabase.from(table).select("*").limit(5000);
        if (error || !data) continue;
        const tableRef = db.table(table);
        const existingIds = new Set((await tableRef.toCollection().primaryKeys()) as string[]);
        const rows = (data as Record<string, unknown>[]).filter((r) => {
          if (!r.client_sync_id) return false;
          return !existingIds.has(r.id as string);
        });
        if (rows.length) await tableRef.bulkPut(rows);
      }
      const { data: settings } = await supabase.from("shop_settings").select("*").limit(1);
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
        await db.bills.bulkPut(bills);
        const billIds = bills.map((b) => b.id);
        const { data: items } = await supabase
          .from("bill_items")
          .select("*")
          .in("bill_id", billIds);
        if (items?.length) await db.bill_items.bulkPut(items);
      }
      const { data: payments } = await supabase
        .from("payment_history")
        .select("*")
        .in("customer_id", customerIds);
      if (payments?.length) await db.payment_history.bulkPut(payments);
    } catch (err) {
      console.warn("customer pull failed", err);
    }
  }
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

export const syncManager = new SyncManager();

export async function getLastPull(): Promise<string | null> {
  return (await getMeta<string>("last_pull")) ?? null;
}
