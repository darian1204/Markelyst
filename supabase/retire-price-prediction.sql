-- Ejecuta este script después de desplegar la versión de la app que ya no
-- consulta presupuestos, precios ni `is_purchased`.
-- Este cambio elimina los datos históricos de precios y presupuestos.

begin;

-- Asegura que las bases antiguas tengan el estado antes de retirar el duplicado.
alter table public.shopping_items add column if not exists status text;

-- Las funciones SECURITY DEFINER no quedan disponibles para PUBLIC/anon.
alter function public.handle_new_user() set search_path = '';
alter function public.is_household_member(uuid) set search_path = '';
alter function public.is_household_owner(uuid) set search_path = '';
alter function public.is_same_household_user(uuid) set search_path = '';
alter function public.is_list_member(uuid) set search_path = '';
alter function public.create_household(text) set search_path = '';
alter function public.create_main_household() set search_path = '';
alter function public.join_household_by_code(text) set search_path = '';
alter function public.regenerate_household_access_code(uuid) set search_path = '';
alter function public.cleanup_old_shopping_data() set search_path = '';

do $sql$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute $command$alter function public.rls_auto_enable() set search_path = ''$command$;
    execute $command$revoke all on function public.rls_auto_enable() from public, anon, authenticated$command$;
  end if;
end
$sql$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_household_member(uuid) from public, anon;
revoke all on function public.is_household_owner(uuid) from public, anon;
revoke all on function public.is_same_household_user(uuid) from public, anon;
revoke all on function public.is_list_member(uuid) from public, anon;
revoke all on function public.create_household(text) from public, anon;
revoke all on function public.create_main_household() from public, anon;
revoke all on function public.join_household_by_code(text) from public, anon;
revoke all on function public.regenerate_household_access_code(uuid) from public, anon;
revoke all on function public.cleanup_old_shopping_data() from public, anon, authenticated;

grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_household_owner(uuid) to authenticated;
grant execute on function public.is_same_household_user(uuid) to authenticated;
grant execute on function public.is_list_member(uuid) to authenticated;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.create_main_household() to authenticated;
grant execute on function public.join_household_by_code(text) to authenticated;
grant execute on function public.regenerate_household_access_code(uuid) to authenticated;

-- Índices de relaciones que siguen existiendo.
create index if not exists household_members_user_id_idx
  on public.household_members(user_id);
create index if not exists households_owner_id_idx
  on public.households(owner_id);
create index if not exists household_replenishment_preferences_created_by_idx
  on public.household_replenishment_preferences(created_by);
create index if not exists product_aliases_created_by_idx
  on public.product_aliases(created_by);
create index if not exists shopping_items_added_by_idx
  on public.shopping_items(added_by);
create index if not exists shopping_items_purchased_by_idx
  on public.shopping_items(purchased_by);
create index if not exists shopping_lists_created_by_idx
  on public.shopping_lists(created_by);
create index if not exists shopping_lists_completed_by_idx
  on public.shopping_lists(completed_by);

-- `status` es la única fuente de verdad.
drop index if exists public.shopping_items_list_created;
drop index if exists public.shopping_items_purchased_at;

do $sql$
begin
  -- Si quedaron filas antiguas sin status, conserva su estado antes de borrar el duplicado.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'shopping_items'
      and column_name = 'is_purchased'
  ) then
    update public.shopping_items
    set status = case when is_purchased then 'purchased' else 'pending' end
    where status is null;
  end if;
end
$sql$;

alter table public.shopping_items
  drop column if exists is_purchased;

-- Orden de borrado por las llaves foráneas existentes.
drop table if exists public.shopping_estimate_items;
drop table if exists public.shopping_estimates;
drop table if exists public.shopping_price_snapshots;
drop table if exists public.household_product_preferences;

commit;
