-- ============================================================
-- shop_ledger — Enhanced RLS security
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor).
-- ============================================================

-- Ensure helper functions are secure and robust.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner'
  );
$$;

create or replace function public.my_customer_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.customers where user_id = auth.uid();
$$;

-- Enable RLS on all tables explicitly
alter table public.profiles         enable row level security;
alter table public.shop_settings    enable row level security;
alter table public.customers        enable row level security;
alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.purchase_history enable row level security;
alter table public.bills            enable row level security;
alter table public.bill_items       enable row level security;
alter table public.payment_history  enable row level security;
alter table public.customer_notes   enable row level security;
alter table public.expenses         enable row level security;

-- ============================================================
-- 1. Profiles: users read/update own, owners read all
-- ============================================================
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_owner());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update using (id = auth.uid() or public.is_owner())
  with check (id = auth.uid() or public.is_owner());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert with check (id = auth.uid() or public.is_owner());

-- ============================================================
-- 2. Shop Settings: owner manages their row, authenticated users read
-- ============================================================
drop policy if exists shop_settings_select on public.shop_settings;
create policy shop_settings_select on public.shop_settings
  for select using (auth.uid() is not null);

drop policy if exists shop_settings_write on public.shop_settings;
create policy shop_settings_write on public.shop_settings
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ============================================================
-- 3. Customers: owner full access, customer reads/links own record
-- ============================================================
drop policy if exists customers_owner_all on public.customers;
create policy customers_owner_all on public.customers
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists customers_self_select on public.customers;
create policy customers_self_select on public.customers
  for select using (user_id = auth.uid());

drop policy if exists customers_self_update on public.customers;
create policy customers_self_update on public.customers
  for update using (user_id = auth.uid() or user_id is null)
  with check (user_id = auth.uid());

-- ============================================================
-- 4. Products & Variants: owner full access, customers read active
-- ============================================================
drop policy if exists products_owner_all on public.products;
create policy products_owner_all on public.products
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists products_customer_read on public.products;
create policy products_customer_read on public.products
  for select using (is_active = true and auth.uid() is not null);

drop policy if exists variants_owner_all on public.product_variants;
create policy variants_owner_all on public.product_variants
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists variants_customer_read on public.product_variants;
create policy variants_customer_read on public.product_variants
  for select using (auth.uid() is not null);

-- ============================================================
-- 5. Purchase History & Supplier notes: Owner only
-- ============================================================
drop policy if exists purchase_owner_all on public.purchase_history;
create policy purchase_owner_all on public.purchase_history
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- 6. Bills: owner full access, customer reads own bills
-- ============================================================
drop policy if exists bills_owner_all on public.bills;
create policy bills_owner_all on public.bills
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists bills_customer_read on public.bills;
create policy bills_customer_read on public.bills
  for select using (
    customer_id in (select public.my_customer_ids())
  );

-- ============================================================
-- 7. Bill Items: owner full access, customer reads items of own bills
-- ============================================================
drop policy if exists bill_items_owner_all on public.bill_items;
create policy bill_items_owner_all on public.bill_items
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists bill_items_customer_read on public.bill_items;
create policy bill_items_customer_read on public.bill_items
  for select using (
    bill_id in (
      select id from public.bills
      where customer_id in (select public.my_customer_ids())
    )
  );

-- ============================================================
-- 8. Payment History: owner full access, customer reads own payments
-- ============================================================
drop policy if exists payment_owner_all on public.payment_history;
create policy payment_owner_all on public.payment_history
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists payment_customer_read on public.payment_history;
create policy payment_customer_read on public.payment_history
  for select using (
    customer_id in (select public.my_customer_ids())
    or bill_id in (
      select id from public.bills
      where customer_id in (select public.my_customer_ids())
    )
  );

-- ============================================================
-- 9. Customer Notes: Owner only
-- ============================================================
drop policy if exists customer_notes_owner_all on public.customer_notes;
create policy customer_notes_owner_all on public.customer_notes
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- 10. Expenses: Owner only
-- ============================================================
drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses
  for all using (public.is_owner()) with check (public.is_owner());
