-- ============================================================
-- shop_ledger — Multi-store support
-- Adds product category, variant unit + barcode, and shop type.
-- Run this once in the Supabase SQL editor after schema.sql.
-- ============================================================

alter table public.products
  add column if not exists category text not null default 'General';

alter table public.product_variants
  add column if not exists unit text not null default 'pcs';

alter table public.product_variants
  add column if not exists barcode text;

alter table public.shop_settings
  add column if not exists store_type text not null default 'general';

create index if not exists idx_products_category   on public.products(category);
create index if not exists idx_variants_barcode    on public.product_variants(barcode);

-- Make the API pick up the new columns immediately.
notify pgrst, 'reload schema';
