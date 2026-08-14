-- Corrección para el error: function gen_random_bytes(integer) does not exist
-- Ejecuta esta query en Supabase > SQL Editor sobre el proyecto ya configurado.

create or replace function public.create_main_household()
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  result public.households;
  generated_code text;
begin
  if auth.uid() is null then raise exception 'Sesión no disponible.'; end if;
  if exists (select 1 from public.households) then raise exception 'La casa ya existe.'; end if;

  loop
    generated_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.households where access_code = generated_code);
  end loop;

  insert into public.households (name, access_code, owner_id)
  values ('Mi casa', generated_code, auth.uid())
  returning * into result;

  insert into public.household_members (household_id, user_id, role)
  values (result.id, auth.uid(), 'owner');
  return result;
end;
$$;

grant execute on function public.create_main_household() to authenticated;
