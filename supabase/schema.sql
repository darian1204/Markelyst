-- ListaMercado · Supabase/PostgreSQL
-- Ejecuta este archivo completo en Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);

-- Compatibilidad con el esquema anterior de ListaMercado, que no tenía email en profiles.
alter table public.profiles add column if not exists email text;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi casa',
  access_code text not null unique,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  status text not null check (status in ('active', 'completed')),
  note text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  completed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  shopping_list_id uuid not null references public.shopping_lists(id) on delete cascade,
  name text not null,
  quantity text,
  unit text not null default 'pieza',
  category text not null check (category in ('frutas_y_verduras', 'lacteos', 'carnes', 'despensa', 'bebidas', 'limpieza', 'higiene', 'otros')),
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'purchased', 'omitted')),
  is_purchased boolean not null default false,
  added_by uuid not null references public.profiles(id) on delete restrict,
  purchased_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  purchased_at timestamptz
);

create unique index if not exists one_active_list_per_household
  on public.shopping_lists(household_id) where status = 'active';
create index if not exists shopping_lists_household_status
  on public.shopping_lists(household_id, status, completed_at desc);
create index if not exists shopping_items_list_created
  on public.shopping_items(shopping_list_id, is_purchased, created_at);
create index if not exists shopping_items_purchased_at
  on public.shopping_items(purchased_at desc) where is_purchased = true;

-- Compatibilidad con proyectos que ya tenían la tabla antes de agregar estados.
alter table public.shopping_items add column if not exists status text;
update public.shopping_items set status = case when is_purchased then 'purchased' else 'pending' end where status is null;
alter table public.shopping_items alter column status set default 'pending';
alter table public.shopping_items alter column status set not null;
alter table public.shopping_items drop constraint if exists shopping_items_status_check;
alter table public.shopping_items add constraint shopping_items_status_check check (status in ('pending', 'purchased', 'omitted'));
create index if not exists shopping_items_list_status_created
  on public.shopping_items(shopping_list_id, status, created_at);

create table if not exists public.product_aliases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  alias text not null,
  canonical_name text not null,
  normalized_name text not null default '',
  quantity text not null default '1',
  unit text not null default 'pieza',
  category text not null check (category in ('frutas_y_verduras', 'lacteos', 'carnes', 'despensa', 'bebidas', 'limpieza', 'higiene', 'otros')),
  default_note text not null default '',
  usage_count integer not null default 0,
  last_used_at timestamptz,
  updated_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (household_id, alias)
);
alter table public.product_aliases add column if not exists normalized_name text;
alter table public.product_aliases add column if not exists default_note text not null default '';
alter table public.product_aliases add column if not exists usage_count integer not null default 0;
alter table public.product_aliases add column if not exists last_used_at timestamptz;
alter table public.product_aliases add column if not exists updated_at timestamptz not null default now();
update public.product_aliases set normalized_name = lower(trim(canonical_name)) where normalized_name is null or normalized_name = '';
alter table public.product_aliases alter column normalized_name set not null;
create index if not exists product_aliases_household_alias on public.product_aliases(household_id, alias);
create index if not exists product_aliases_household_normalized on public.product_aliases(household_id, normalized_name, usage_count desc, last_used_at desc);

create unique index if not exists one_household_per_user
  on public.household_members(user_id);

-- Si el proyecto ya tenía la migración anterior, quitamos triggers que reemplazaban
-- la hora del celular por now() y bloqueaban los cambios del nuevo flujo.
drop trigger if exists shopping_lists_initialize_audit on public.shopping_lists;
drop trigger if exists shopping_items_initialize_audit on public.shopping_items;
drop trigger if exists shopping_lists_audit on public.shopping_lists;
drop trigger if exists shopping_items_audit on public.shopping_items;
drop trigger if exists households_protect_sensitive on public.households;

-- Crea el perfil automáticamente cuando Supabase Auth registra una cuenta.
update public.profiles as profiles
set email = coalesce(users.email, '')
from auth.users as users
where profiles.id = users.id and profiles.email is null;

alter table public.profiles alter column email set not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Estas funciones leen household_members sin quedar atrapadas por RLS recursivo.
create or replace function public.is_household_member(target_household_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = target_household_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_household_owner(target_household_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.households
    where id = target_household_id and owner_id = auth.uid()
  );
$$;

create or replace function public.is_same_household_user(target_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = auth.uid() and theirs.user_id = target_user_id
  );
$$;

create or replace function public.is_list_member(target_list_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.shopping_lists
    where id = target_list_id and public.is_household_member(household_id)
  );
$$;

-- Solo puede existir una casa principal. La operación es atómica.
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
    -- gen_random_bytes(integer) no está disponible en todos los proyectos de Supabase.
    -- gen_random_uuid() sí es compatible y produce un código suficientemente único aquí.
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

create or replace function public.join_household_by_code(p_access_code text)
returns public.households
language plpgsql security definer set search_path = public
as $$
declare
  result public.households;
begin
  if auth.uid() is null then raise exception 'Sesión no disponible.'; end if;
  select * into result from public.households where upper(access_code) = upper(trim(p_access_code)) limit 1;
  if result.id is null then raise exception 'El código de acceso no existe.'; end if;

  insert into public.household_members (household_id, user_id, role)
  values (result.id, auth.uid(), 'member')
  on conflict (household_id, user_id) do nothing;
  return result;
end;
$$;

-- La limpieza se ejecuta al consultar la app. Las listas/productos no superan 30 días.
create or replace function public.cleanup_old_shopping_data()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.shopping_items
  where status = 'purchased' and purchased_at < now() - interval '30 days';

  delete from public.shopping_lists
  where (status = 'completed' and completed_at < now() - interval '30 days')
     or (status = 'active' and created_at < now() - interval '30 days');
end;
$$;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;
alter table public.product_aliases enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_same_household_user(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists households_select on public.households;
create policy households_select on public.households for select to authenticated
  using (public.is_household_member(id));
drop policy if exists households_update on public.households;
create policy households_update on public.households for update to authenticated
  using (public.is_household_owner(id)) with check (public.is_household_owner(id));

drop policy if exists household_members_select on public.household_members;
create policy household_members_select on public.household_members for select to authenticated
  using (public.is_household_member(household_id));

drop policy if exists shopping_lists_select on public.shopping_lists;
create policy shopping_lists_select on public.shopping_lists for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists shopping_lists_insert on public.shopping_lists;
create policy shopping_lists_insert on public.shopping_lists for insert to authenticated
  with check (created_by = auth.uid() and public.is_household_member(household_id));
drop policy if exists shopping_lists_update on public.shopping_lists;
create policy shopping_lists_update on public.shopping_lists for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));

drop policy if exists shopping_items_select on public.shopping_items;
create policy shopping_items_select on public.shopping_items for select to authenticated
  using (public.is_list_member(shopping_list_id));
drop policy if exists shopping_items_insert on public.shopping_items;
create policy shopping_items_insert on public.shopping_items for insert to authenticated
  with check (added_by = auth.uid() and public.is_list_member(shopping_list_id));
drop policy if exists shopping_items_update on public.shopping_items;
create policy shopping_items_update on public.shopping_items for update to authenticated
  using (public.is_list_member(shopping_list_id)) with check (public.is_list_member(shopping_list_id));
drop policy if exists shopping_items_delete on public.shopping_items;
create policy shopping_items_delete on public.shopping_items for delete to authenticated
  using (public.is_list_member(shopping_list_id));

drop policy if exists product_aliases_select on public.product_aliases;
create policy product_aliases_select on public.product_aliases for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists product_aliases_insert on public.product_aliases;
create policy product_aliases_insert on public.product_aliases for insert to authenticated
  with check (created_by = auth.uid() and public.is_household_member(household_id));
drop policy if exists product_aliases_update on public.product_aliases;
create policy product_aliases_update on public.product_aliases for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists product_aliases_delete on public.product_aliases;
create policy product_aliases_delete on public.product_aliases for delete to authenticated
  using (public.is_household_member(household_id));

grant select, update on public.profiles to authenticated;
grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update on public.shopping_lists to authenticated;
grant select, insert, update, delete on public.shopping_items to authenticated;
grant select, insert, update, delete on public.product_aliases to authenticated;
grant execute on function public.create_main_household() to authenticated;
grant execute on function public.join_household_by_code(text) to authenticated;
grant execute on function public.cleanup_old_shopping_data() to authenticated;

-- Si ya existían usuarios antes de crear el trigger, sincroniza sus perfiles.
insert into public.profiles (id, email, display_name)
select id, coalesce(email, ''), coalesce(raw_user_meta_data ->> 'display_name', split_part(coalesce(email, ''), '@', 1))
from auth.users
on conflict (id) do update set email = excluded.email;
