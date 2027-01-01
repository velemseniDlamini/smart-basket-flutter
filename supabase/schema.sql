create table if not exists public.shopping_receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  store_name text not null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total numeric(12, 2) not null check (total >= 0),
  created_at timestamptz not null default now()
);

alter table public.shopping_receipts enable row level security;

grant select, insert on public.shopping_receipts to authenticated;

drop policy if exists "Users can read their own receipts"
  on public.shopping_receipts;

create policy "Users can read their own receipts"
  on public.shopping_receipts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own receipts"
  on public.shopping_receipts;

create policy "Users can create their own receipts"
  on public.shopping_receipts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

grant delete on public.shopping_receipts to authenticated;

drop policy if exists "Users can delete their own receipts"
  on public.shopping_receipts;

create policy "Users can delete their own receipts"
  on public.shopping_receipts
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Lets a signed-in shopper delete their own account. It takes no arguments, so
-- it can only ever delete the caller. Their receipts are deleted with it.
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
