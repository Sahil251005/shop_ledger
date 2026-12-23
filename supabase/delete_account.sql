-- ============================================================
-- shop_ledger — Account deletion
-- Run this ONCE in the Supabase SQL editor (Dashboard → SQL Editor).
-- Safe to re-run.
-- ============================================================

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
    -- Owner of this single-shop app: remove every shop record.
    delete from public.customer_notes where true;
    delete from public.payment_history where true;
    delete from public.bill_items where true;
    delete from public.bills where true;
    delete from public.purchase_history where true;
    delete from public.product_variants where true;
    delete from public.products where true;
    delete from public.customers where true;
    delete from public.shop_settings where true;

    -- Restore a clean default shop so the next owner signup starts fresh.
    insert into public.shop_settings (id, shop_name, upi_id, phone, bill_prefix, default_lang)
    values ('00000000-0000-0000-0000-000000000001', 'My Shop', '9834224045@ybl', '919834224045', 'BILL', 'en')
    on conflict (id) do nothing;
  else
    -- Customer: keep the shop owner's ledger, only unlink this login.
    update public.customers set user_id = null where user_id = uid;
  end if;

  -- Remove the profile row and the auth login itself.
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

grant execute on function public.delete_my_account() to authenticated;
