-- Ejecuta este parche si tu proyecto Supabase ya tenía creada la tabla shopping_items.
-- `status` es la única fuente de verdad para el estado de compra.
alter table public.shopping_items add column if not exists status text;

do $sql$
begin
  -- Conserva compras antiguas solo cuando la base todavía tiene el campo legado.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'shopping_items'
      and column_name = 'is_purchased'
  ) then
    update public.shopping_items
    set status = case when is_purchased then 'purchased' else 'pending' end
    where status is null;
  else
    update public.shopping_items
    set status = 'pending'
    where status is null;
  end if;
end
$sql$;

alter table public.shopping_items alter column status set default 'pending';
alter table public.shopping_items alter column status set not null;
alter table public.shopping_items drop constraint if exists shopping_items_status_check;
alter table public.shopping_items
  add constraint shopping_items_status_check check (status in ('pending', 'purchased', 'omitted'));

create index if not exists shopping_items_list_status_created
  on public.shopping_items(shopping_list_id, status, created_at);
