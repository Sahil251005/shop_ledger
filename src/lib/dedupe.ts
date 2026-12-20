import { db, queueUpsert } from "./db";
import { supabase } from "./supabase";
import type { Customer } from "./types";

export function normalizePhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits;
}

export interface CustomerGroup {
  primary: Customer;
  ids: string[];
}

function pickPrimary(list: Customer[]): Customer {
  return [...list].sort((a, b) => {
    const ua = a.user_id ? 1 : 0;
    const ub = b.user_id ? 1 : 0;
    if (ua !== ub) return ub - ua;
    return a.created_at.localeCompare(b.created_at);
  })[0];
}

export function groupCustomers(customers: Customer[]): CustomerGroup[] {
  const buckets = new Map<string, Customer[]>();
  for (const c of customers) {
    const phone = normalizePhone(c.phone);
    // Only merge records that share a real phone number. Without a phone we
    // cannot tell two different people with the same name apart, so keep them
    // separate.
    const key = phone ? `phone:${phone}` : `id:${c.id}`;
    const list = buckets.get(key) ?? [];
    list.push(c);
    buckets.set(key, list);
  }
  return Array.from(buckets.values()).map((list) => ({
    primary: pickPrimary(list),
    ids: list.map((c) => c.id),
  }));
}

export async function mergeDuplicateCustomers(): Promise<number> {
  const customers = await db.customers.toArray();
  if (customers.length === 0) return 0;

  const groups = groupCustomers(customers);
  let removed = 0;

  for (const group of groups) {
    if (group.ids.length < 2) continue;
    const primaryId = group.primary.id;
    const duplicateIds = group.ids.filter((id) => id !== primaryId);

    await db.transaction(
      "rw",
      [db.customers, db.bills, db.payment_history, db.customer_notes, db.sync_queue],
      async () => {
        const bills = await db.bills.where("customer_id").anyOf(duplicateIds).toArray();
        for (const bill of bills) {
          await db.bills.update(bill.id, { customer_id: primaryId });
          const updated = await db.bills.get(bill.id);
          if (updated) await queueUpsert("bills", { ...updated });
        }

        const payments = await db.payment_history
          .where("customer_id")
          .anyOf(duplicateIds)
          .toArray();
        for (const p of payments) {
          await db.payment_history.update(p.id, { customer_id: primaryId });
          const updated = await db.payment_history.get(p.id);
          if (updated) await queueUpsert("payment_history", { ...updated });
        }

        const notes = await db.customer_notes
          .where("customer_id")
          .anyOf(duplicateIds)
          .toArray();
        for (const n of notes) {
          await db.customer_notes.update(n.id, { customer_id: primaryId });
          const updated = await db.customer_notes.get(n.id);
          if (updated) await queueUpsert("customer_notes", { ...updated });
        }

        await db.customers.bulkDelete(duplicateIds);
        removed += duplicateIds.length;
      },
    );

    try {
      // Reassign server-side children first, then remove the duplicate
      // customer rows. Deleting first would null the bills' customer_id
      // (FK on delete set null) and detach their history.
      await supabase.from("bills").update({ customer_id: primaryId }).in("customer_id", duplicateIds);
      await supabase.from("payment_history").update({ customer_id: primaryId }).in("customer_id", duplicateIds);
      await supabase.from("customer_notes").update({ customer_id: primaryId }).in("customer_id", duplicateIds);
      await supabase.from("customers").delete().in("id", duplicateIds);
    } catch {
      /* offline: local merge stands, server cleanup is best-effort */
    }
  }

  return removed;
}
