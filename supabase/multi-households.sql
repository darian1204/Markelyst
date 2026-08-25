-- Markelyst: varias casas por cuenta, con token independiente por casa.
-- Ejecutar en Supabase SQL Editor después del esquema actual.

create or replace function public.create_household(p_name text default 'Mi casa')
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  result public.households;
  generated_code text;
begin
  if auth.uid() is null then raise exception 'Sesión no disponible.'; end if;
  loop
    generated_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from public.households where access_code = generated_code);
  end loop;
  insert into public.households (name, access_code, owner_id)
  values (coalesce(nullif(trim(p_name), ''), 'Mi casa'), generated_code, auth.uid())
  returning * into result;
  insert into public.household_members (household_id, user_id, role)
  values (result.id, auth.uid(), 'owner');
  return result;
end;
$$;

grant execute on function public.create_household(text) to authenticated;

create or replace function public.create_main_household()
returns public.households
language sql security definer set search_path = public
as $$ select public.create_household('Mi casa'); $$;

grant execute on function public.create_main_household() to authenticated;

create or replace function public.regenerate_household_access_code(p_household_id uuid)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  result public.households;
  generated_code text;
begin
  if auth.uid() is null then raise exception 'Sesión no disponible.'; end if;
  if not public.is_household_member(p_household_id) then raise exception 'Casa no disponible.'; end if;
  loop
    generated_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from public.households where access_code = generated_code);
  end loop;
  update public.households set access_code = generated_code where id = p_household_id returning * into result;
  return result;
end;
$$;

grant execute on function public.regenerate_household_access_code(uuid) to authenticated;

drop policy if exists households_update on public.households;
create policy households_update on public.households for update to authenticated
  using (public.is_household_member(id)) with check (public.is_household_member(id));
