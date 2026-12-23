-- ============================================================
-- shop_ledger — Per-owner shop settings (UPI ID / QR)
-- Run this ONCE in the Supabase SQL editor. Safe to re-run.
-- ============================================================

-- 1. Add per-owner column and migrate the old single settings row.
alter table public.shop_settings
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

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

-- 2. New users: create profile and, for owners, a blank settings row.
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

-- 3. RLS for per-owner settings: owners edit only their row; signed-in
--    customers can read the shop settings.
alter table public.shop_settings enable row level security;

drop policy if exists shop_settings_select on public.shop_settings;
create policy shop_settings_select on public.shop_settings
  for select using (auth.uid() is not null);

drop policy if exists shop_settings_write on public.shop_settings;
create policy shop_settings_write on public.shop_settings
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- 4. Account deletion (owner wipes their shop + settings; customer unlinks).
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
