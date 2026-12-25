-- ============================================================
-- shop_ledger — Expenses + buying-price migration
-- Safe to run on an existing install (idempotent).
-- Run this in the Supabase SQL Editor.
-- ============================================================

-- ---------- Buying price on variants ----------
alter table public.product_variants
  add column if not exists buying_price numeric(12,2) not null default 0;

-- ---------- Expenses ----------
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

-- Upgrade an expenses table created before profit snapshots existed.
alter table public.expenses
  add column if not exists profit_before numeric(12,2);
alter table public.expenses
  add column if not exists profit_after numeric(12,2);

create index if not exists idx_expenses_date on public.expenses(expense_date desc);

alter table public.expenses enable row level security;

drop policy if exists expenses_owner_all on public.expenses;
create policy expenses_owner_all on public.expenses
  for all using (public.is_owner()) with check (public.is_owner());

-- ---------- Account deletion must also clear expenses ----------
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
