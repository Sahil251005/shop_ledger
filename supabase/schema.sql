-- ============================================================
-- shop_ledger — Fresh standalone Supabase schema
-- Offline-first retail shop billing & stock
-- Run this in the Supabase SQL editor.
-- ============================================================

-- ---------- Extensions ----------
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. profiles
-- ============================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null default 'customer' check (role in ('owner','customer')),
  full_name   text,
  phone       text,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- 2. shop_settings (one row per owner)
-- ============================================================
create table if not exists public.shop_settings (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references auth.users(id) on delete cascade,
  shop_name     text not null default 'My Shop',
  upi_id        text not null default '',
  phone         text not null default '',
  bill_prefix   text not null default 'BILL',
  default_lang  text not null default 'en' check (default_lang in ('en','mr')),
  updated_at    timestamptz not null default now()
);

-- Upgrade an existing single-row install to per-owner settings.
alter table public.shop_settings
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

-- Copy the legacy global row into the current owner's own row (id = owner id),
-- then drop the shared row. No-op on a fresh install / already-migrated DB.
insert into public.shop_settings
  (id, owner_id, shop_name, upi_id, phone, bill_prefix, default_lang, updated_at)
select p.id, p.id, s.shop_name, s.upi_id, s.phone, s.bill_prefix, s.default_lang, s.updated_at
from public.shop_settings s
cross join (
  select id from public.profiles where role = 'owner' order by created_at asc limit 1
) p
where s.owner_id is null
  and not exists (select 1 from public.shop_settings x where x.owner_id = p.id)
on conflict (id) do nothing;

delete from public.shop_settings s
where s.owner_id is null
  and exists (select 1 from public.shop_settings x where x.owner_id is not null);

create unique index if not exists idx_shop_settings_owner
  on public.shop_settings(owner_id) where owner_id is not null;

-- ============================================================
-- 3. customers
-- ============================================================
create table if not exists public.customers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users(id) on delete set null,
  name            text not null,
  phone           text,
  notes           text,
  client_sync_id  uuid not null unique,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ============================================================
-- 4. products
-- ============================================================
create table if not exists public.products (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  image_url           text,
  usage_instructions  text,
  is_active           boolean not null default true,
  client_sync_id      uuid not null unique,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ============================================================
-- 5. product_variants
-- ============================================================
create table if not exists public.product_variants (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products(id) on delete cascade,
  label           text not null,
  price           numeric(12,2) not null default 0,
  buying_price    numeric(12,2) not null default 0,
  stock_qty       integer not null default 0,
  client_sync_id  uuid not null unique,
  updated_at      timestamptz not null default now()
);

-- Upgrade existing installs that predate buying-price tracking.
alter table public.product_variants
  add column if not exists buying_price numeric(12,2) not null default 0;

-- ============================================================
-- 6. purchase_history
-- ============================================================
create table if not exists public.purchase_history (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products(id) on delete cascade,
  variant_id      uuid references public.product_variants(id) on delete set null,
  qty_added       integer not null default 0,
  unit_cost       numeric(12,2) not null default 0,
  supplier_note   text,
  purchased_at    timestamptz not null default now(),
  client_sync_id  uuid not null unique
);

-- ============================================================
-- 7. bills
-- ============================================================
create table if not exists public.bills (
  id              uuid primary key default gen_random_uuid(),
  bill_number     text not null,
  customer_id     uuid references public.customers(id) on delete set null,
  subtotal        numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  total_amount    numeric(12,2) not null default 0,
  paid_amount     numeric(12,2) not null default 0,
  payment_status  text not null default 'unpaid' check (payment_status in ('paid','unpaid','partial')),
  created_at      timestamptz not null default now(),
  client_sync_id  uuid not null unique
);

-- ============================================================
-- 8. bill_items
-- ============================================================
create table if not exists public.bill_items (
  id              uuid primary key default gen_random_uuid(),
  bill_id         uuid not null references public.bills(id) on delete cascade,
  product_id      uuid references public.products(id) on delete set null,
  variant_id      uuid references public.product_variants(id) on delete set null,
  product_name    text not null,
  variant_label   text,
  qty             integer not null default 1,
  unit_price      numeric(12,2) not null default 0,
  line_total      numeric(12,2) not null default 0,
  client_sync_id  uuid not null unique
);

-- ============================================================
-- 9. payment_history
-- ============================================================
create table if not exists public.payment_history (
  id              uuid primary key default gen_random_uuid(),
  bill_id         uuid references public.bills(id) on delete cascade,
  customer_id     uuid references public.customers(id) on delete cascade,
  amount          numeric(12,2) not null default 0,
  payment_mode    text not null default 'cash' check (payment_mode in ('cash','upi','card','other')),
  paid_at         timestamptz not null default now(),
  note            text,
  client_sync_id  uuid not null unique
);

-- ============================================================
-- 10. customer_notes
-- ============================================================
create table if not exists public.customer_notes (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references public.customers(id) on delete cascade,
  note            text not null,
  follow_up_date  date,
  created_at      timestamptz not null default now(),
  client_sync_id  uuid not null unique
);

-- ============================================================
-- 11. expenses (owner-recorded running costs)
-- ============================================================
create table if not exists public.expenses (
  id              uuid primary key default gen_random_uuid(),
  amount          numeric(12,2) not null default 0,
  category        text not null default 'General',
  note            text,
  expense_date    date not null default current_date,
  profit_before   numeric(12,2),
  profit_after    numeric(12,2),
  client_sync_id  uuid not null unique,
  updated_at      timestamptz not null default now()
);

-- ============================================================
-- Indexes
-- ============================================================
create index if not exists idx_customers_user_id        on public.customers(user_id);
create index if not exists idx_customers_phone          on public.customers(phone);
create index if not exists idx_variants_product         on public.product_variants(product_id);
create index if not exists idx_purchases_product        on public.purchase_history(product_id);
create index if not exists idx_bills_customer           on public.bills(customer_id);
create index if not exists idx_bills_created_at         on public.bills(created_at desc);
create index if not exists idx_bill_items_bill          on public.bill_items(bill_id);
create index if not exists idx_payment_history_bill     on public.payment_history(bill_id);
create index if not exists idx_payment_history_customer on public.payment_history(customer_id);
create index if not exists idx_customer_notes_customer  on public.customer_notes(customer_id);
create index if not exists idx_bills_client_sync        on public.bills(client_sync_id);
create index if not exists idx_products_client_sync     on public.products(client_sync_id);
create index if not exists idx_expenses_date            on public.expenses(expense_date desc);

-- ============================================================
-- Helper: is_owner()
-- ============================================================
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

-- ============================================================
-- Trigger: new auth user -> profile
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'customer'),
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do update
    set role = excluded.role,
        full_name = excluded.full_name,
        phone = excluded.phone;

  -- Every owner gets their own settings row, starting with a blank UPI ID
  -- that they must fill in before a QR code can be generated.
  if coalesce(new.raw_user_meta_data->>'role', 'customer') = 'owner' then
    insert into public.shop_settings (id, owner_id, shop_name, upi_id, phone)
    values (
      new.id,
      new.id,
      coalesce(new.raw_user_meta_data->>'full_name', 'My Shop'),
      '',
      coalesce(new.raw_user_meta_data->>'phone', '')
    )
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Trigger: bump updated_at
-- ============================================================
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_customers_touch on public.customers;
create trigger trg_customers_touch before update on public.customers
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_products_touch on public.products;
create trigger trg_products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ============================================================
-- Dashboard helper: customer self lookup (RLS-safe via function)
-- ============================================================
create or replace function public.my_customer_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.customers where user_id = auth.uid();
$$;

-- ============================================================
-- Customer self-service: claim the shop customer record that
-- matches the phone number saved on the signed-up profile.
-- Runs as definer so the customer can write only their own link.
-- ============================================================
create or replace function public.claim_customer_account()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_id uuid;
  my_phone text;
begin
  if auth.uid() is null then
    return null;
  end if;

  select regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')
    into my_phone
    from public.profiles
    where id = auth.uid();

  if coalesce(my_phone, '') = '' then
    return null;
  end if;

  if exists (select 1 from public.customers where user_id = auth.uid()) then
    select id into claimed_id from public.customers where user_id = auth.uid() limit 1;
    return claimed_id;
  end if;

  update public.customers
    set user_id = auth.uid(), updated_at = now()
    where id = (
      select id from public.customers
      where user_id is null
        and regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') = my_phone
      order by created_at asc
      limit 1
    )
    returning id into claimed_id;

  return claimed_id;
end;
$$;

-- Permanently delete the signed-in user's account.
-- Owner: wipes the entire shop (single-shop app) including their settings.
-- Customer: unlinks their login from the shop customer record but keeps the
-- owner's ledger/bills intact. Then removes the profile and the auth user.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  my_role text;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select role into my_role from public.profiles where id = uid;

  if my_role = 'owner' then
    delete from public.expenses where true;
    delete from public.customer_notes where true;
    delete from public.payment_history where true;
    delete from public.bill_items where true;
    delete from public.bills where true;
    delete from public.purchase_history where true;
    delete from public.product_variants where true;
    delete from public.products where true;
    delete from public.customers where true;
    delete from public.shop_settings where owner_id = uid or owner_id is null;
  else
    update public.customers set user_id = null where user_id = uid;
  end if;

  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

grant execute on function public.delete_my_account() to authenticated;


-- ============================================================
-- Enable RLS
-- ============================================================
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
-- Policies: profiles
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
-- Policies: shop_settings (owner writes, everyone reads)
-- ============================================================
drop policy if exists shop_settings_select on public.shop_settings;
create policy shop_settings_select on public.shop_settings
  for select using (auth.uid() is not null);

drop policy if exists shop_settings_write on public.shop_settings;
create policy shop_settings_write on public.shop_settings
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ============================================================
-- Policies: customers
-- ============================================================
drop policy if exists customers_owner_all on public.customers;
create policy customers_owner_all on public.customers
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists customers_self_select on public.customers;
create policy customers_self_select on public.customers
  for select using (user_id = auth.uid());

-- ============================================================
-- Policies: products (owner writes, customers can read active)
-- ============================================================
drop policy if exists products_owner_all on public.products;
create policy products_owner_all on public.products
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists products_customer_read on public.products;
create policy products_customer_read on public.products
  for select using (is_active = true);

drop policy if exists variants_owner_all on public.product_variants;
create policy variants_owner_all on public.product_variants
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists variants_customer_read on public.product_variants;
create policy variants_customer_read on public.product_variants
  for select using (true);

-- ============================================================
-- Policies: purchase_history (owner only)
-- ============================================================
drop policy if exists purchase_owner_all on public.purchase_history;
create policy purchase_owner_all on public.purchase_history
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- Policies: bills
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
-- Policies: bill_items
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
-- Policies: payment_history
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
-- Policies: customer_notes (owner only)
-- ============================================================
drop policy if exists customer_notes_owner_all on public.customer_notes;
create policy customer_notes_owner_all on public.customer_notes
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- Policies: expenses (owner only)
-- ============================================================
drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- Storage bucket: product-images
-- ============================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists product_images_public_read on storage.objects;
create policy product_images_public_read on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists product_images_owner_write on storage.objects;
create policy product_images_owner_write on storage.objects
  for insert with check (bucket_id = 'product-images' and public.is_owner());

drop policy if exists product_images_owner_update on storage.objects;
create policy product_images_owner_update on storage.objects
  for update using (bucket_id = 'product-images' and public.is_owner());

drop policy if exists product_images_owner_delete on storage.objects;
create policy product_images_owner_delete on storage.objects
  for delete using (bucket_id = 'product-images' and public.is_owner());

-- (No global settings seed: each owner gets a row via handle_new_user.)
