# Shop Ledger

Offline-first retail billing, stock and customer-credit PWA for a small local shop.
Runs entirely in the browser with Dexie/IndexedDB as the local source of truth and syncs
to Supabase when online.

## Stack

- React + TypeScript + Vite + Tailwind CSS v4
- `lucide-react` icons, `qrcode.react` for UPI QR codes
- Dexie (IndexedDB) local database with an idempotent `sync_queue`
- Supabase (Postgres + RLS + Auth + Storage) — free tier
- `vite-plugin-pwa` for the manifest, service worker and offline app shell

## Setup

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
   It creates every table, RLS policy, index, the `product-images` storage bucket
   and the `on_auth_user_created` profile trigger.
2. Create an owner account (sign up in the app, then set the profile role):
   ```sql
   update public.profiles set role = 'owner' where id = '<auth user id>';
   ```
   New accounts default to `customer`.
3. Copy the environment file and fill in your project values:
   ```bash
   cp .env.example .env
   ```
4. Install and run:
   ```bash
   bun install
   bun run dev
   ```

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Vite dev server on port 4000 |
| `bun run build` | Type check + production build (also emits the PWA service worker) |
| `bun run typecheck` | TypeScript only |
| `bun run preview` | Preview the production build |

## Offline behaviour

Every local write creates a UUID `client_sync_id` and appends an idempotent upsert to
`sync_queue`. The queue flushes in parent-first order:

`customers → products → product_variants → purchase_history → bills → bill_items → payment_history → customer_notes`

using `.upsert(..., { onConflict: 'client_sync_id' })`. Failed rows stay queued so nothing
is dropped when the network or session is unavailable.

## Billing rules

- Whole-count variants with integer `stock_qty`.
- Flat ₹ discount only (`discount_amount`), never a percentage.
- Zero stock shows an amber warning but never blocks a sale.
- WhatsApp receipts intentionally omit the discount line.
- No profit calculations anywhere; purchases are logged separately from sales.

## Deploy

The repo includes `vercel.json` for SPA rewrites and service-worker cache headers.
Push to GitHub, import into Vercel and add the two `VITE_SUPABASE_*` environment
variables.
