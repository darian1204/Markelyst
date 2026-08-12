-- La lista: esquema mínimo compartido para una casa.
-- Ejecutar en el SQL Editor de Supabase sobre un proyecto nuevo.

create extension if not exists "pgcrypto";

create type public.household_role as enum ('owner', 'member');
create type public.shopping_list_status as enum ('active', 'completed');
create type public.shopping_item_category as enum (
  'frutas_y_verduras', 'lacteos', 'carnes', 'despensa', 'bebidas',
  'limpieza', 'higiene', 'otros'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi casa' check (char_length(name) between 1 and 60),
  access_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.household_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create unique index one_household_per_user on public.household_members(user_id);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null default 'Lista de esta semana' check (char_length(title) between 1 and 100),
  status public.shopping_list_status not null default 'active',
  note text check (note is null or char_length(note) <= 500),
  created_by uuid not null references auth.users(id),
  completed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint shopping_lists_completion_consistency check ((status = 'active' and completed_at is null and completed_by is null) or (status = 'completed' and completed_at is not null and completed_by is not null))
);

create unique index one_active_list_per_household on public.shopping_lists(household_id) where status = 'active';

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  shopping_list_id uuid not null references public.shopping_lists(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  quantity text,
  unit text not null default 'pieza' check (char_length(unit) between 1 and 20),
  category public.shopping_item_category not null default 'otros',
  note text check (note is null or char_length(note) <= 240),
  is_purchased boolean not null default false,
  added_by uuid not null references auth.users(id),
  purchased_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  purchased_at timestamptz,
  constraint shopping_items_purchase_consistency check ((is_purchased = false and purchased_at is null and purchased_by is null) or (is_purchased = true and purchased_at is not null and purchased_by is not null))
);

create index shopping_items_shopping_list_id_idx on public.shopping_items(shopping_list_id);
create index shopping_lists_household_history_idx on public.shopping_lists(household_id, completed_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger shopping_lists_updated_at before update on public.shopping_lists for each row execute function public.touch_updated_at();
create trigger shopping_items_updated_at before update on public.shopping_items for each row execute function public.touch_updated_at();

create or replace function public.initialize_list_audit_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.created_by = auth.uid();
  new.status = 'active';
  new.completed_by = null;
  new.completed_at = null;
  return new;
end;
$$;

create or replace function public.initialize_item_audit_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.added_by = auth.uid();
  new.is_purchased = false;
  new.purchased_by = null;
  new.purchased_at = null;
  return new;
end;
$$;

create trigger shopping_lists_initialize_audit before insert on public.shopping_lists for each row execute function public.initialize_list_audit_fields();
create trigger shopping_items_initialize_audit before insert on public.shopping_items for each row execute function public.initialize_item_audit_fields();

create or replace function public.protect_list_audit_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'completed' then
    raise exception 'Las listas completadas son de solo lectura';
  end if;

  new.household_id = old.household_id;
  new.created_by = old.created_by;
  new.created_at = old.created_at;
  if new.status = 'completed' and old.status <> 'completed' then
    new.completed_by = auth.uid();
    new.completed_at = now();
  elsif new.status = 'active' then
    new.completed_by = null;
    new.completed_at = null;
  else
    new.completed_by = old.completed_by;
    new.completed_at = old.completed_at;
  end if;
  return new;
end;
$$;

create or replace function public.protect_item_audit_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.shopping_list_id <> old.shopping_list_id then
    raise exception 'No se puede mover un producto entre listas';
  end if;
  if not exists (
    select 1
    from public.shopping_lists
    where id = old.shopping_list_id and status = 'active'
  ) then
    raise exception 'Los productos de listas completadas son de solo lectura';
  end if;

  new.shopping_list_id = old.shopping_list_id;
  new.added_by = old.added_by;
  new.created_at = old.created_at;
  if new.is_purchased and not old.is_purchased then
    new.purchased_by = auth.uid();
    new.purchased_at = now();
  elsif not new.is_purchased then
    new.purchased_by = null;
    new.purchased_at = null;
  else
    new.purchased_by = old.purchased_by;
    new.purchased_at = old.purchased_at;
  end if;
  return new;
end;
$$;

create trigger shopping_lists_audit before update on public.shopping_lists for each row execute function public.protect_list_audit_fields();
create trigger shopping_items_audit before update on public.shopping_items for each row execute function public.protect_item_audit_fields();

create or replace function public.protect_household_sensitive_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.owner_id = old.owner_id;
  new.access_code = old.access_code;
  return new;
end;
$$;

create trigger households_protect_sensitive before update on public.households for each row execute function public.protect_household_sensitive_fields();

create or replace function public.is_household_member(target_household_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.household_members where household_id = target_household_id and user_id = auth.uid());
$$;

create or replace function public.is_list_member(target_shopping_list_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.shopping_lists lists
    join public.household_members members on members.household_id = lists.household_id
    where lists.id = target_shopping_list_id and members.user_id = auth.uid()
  );
$$;

create or replace function public.is_active_shopping_list(target_shopping_list_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.shopping_lists
    where id = target_shopping_list_id and status = 'active'
  );
$$;

create or replace function public.can_read_profile(target_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select target_user_id = auth.uid() or exists (
    select 1 from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = auth.uid() and theirs.user_id = target_user_id
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.create_household_for_first_user()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_household public.households;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'Esta cuenta ya pertenece a una casa';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('la-lista-household-bootstrap', 0));
  if exists (select 1 from public.households) then
    raise exception 'La casa principal ya existe; usa un código de acceso';
  end if;

  insert into public.households (owner_id, name) values (auth.uid(), 'Mi casa') returning * into new_household;
  insert into public.household_members (household_id, user_id, role) values (new_household.id, auth.uid(), 'owner');
  insert into public.shopping_lists (household_id, title) values (new_household.id, 'Lista de esta semana');
  return to_jsonb(new_household);
end;
$$;

create or replace function public.join_household_by_access_code(requested_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target_household public.households;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'Esta cuenta ya pertenece a una casa';
  end if;
  select * into target_household from public.households
  where access_code = upper(trim(requested_code))
  for update;
  if not found then raise exception 'Código de casa inválido'; end if;

  insert into public.household_members (household_id, user_id, role)
  values (target_household.id, auth.uid(), 'member');
  return to_jsonb(target_household);
end;
$$;

create or replace function public.get_or_create_active_list(target_household_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  active_list public.shopping_lists;
begin
  if not public.is_household_member(target_household_id) then raise exception 'No tienes acceso a esta casa'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_household_id::text, 0));
  select * into active_list from public.shopping_lists
  where household_id = target_household_id and status = 'active';
  if not found then
    insert into public.shopping_lists (household_id, title)
    values (target_household_id, 'Lista de esta semana')
    returning * into active_list;
  end if;
  return to_jsonb(active_list);
end;
$$;

revoke all on function public.create_household_for_first_user() from public;
revoke all on function public.join_household_by_access_code(text) from public;
revoke all on function public.get_or_create_active_list(uuid) from public;
revoke all on function public.is_active_shopping_list(uuid) from public;
grant execute on function public.create_household_for_first_user() to authenticated;
grant execute on function public.join_household_by_access_code(text) to authenticated;
grant execute on function public.get_or_create_active_list(uuid) to authenticated;
grant execute on function public.is_active_shopping_list(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;

create policy "profiles visible within household" on public.profiles for select using (public.can_read_profile(id));
create policy "profiles update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members read household" on public.households for select using (public.is_household_member(id) or owner_id = auth.uid());
create policy "members update household name" on public.households for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "members read membership" on public.household_members for select using (public.is_household_member(household_id) or user_id = auth.uid());
create policy "members read lists" on public.shopping_lists for select using (public.is_household_member(household_id));
create policy "members create active lists" on public.shopping_lists for insert with check (
  public.is_household_member(household_id)
  and status = 'active'
  and created_by = auth.uid()
);
create policy "members update active lists" on public.shopping_lists for update
  using (public.is_household_member(household_id) and status = 'active')
  with check (public.is_household_member(household_id) and status in ('active', 'completed'));

create policy "members read items" on public.shopping_items for select using (public.is_list_member(shopping_list_id));
create policy "members create items in active lists" on public.shopping_items for insert with check (
  public.is_list_member(shopping_list_id)
  and public.is_active_shopping_list(shopping_list_id)
  and added_by = auth.uid()
);
create policy "members update items in active lists" on public.shopping_items for update
  using (public.is_list_member(shopping_list_id) and public.is_active_shopping_list(shopping_list_id))
  with check (public.is_list_member(shopping_list_id) and public.is_active_shopping_list(shopping_list_id));
create policy "members delete items from active lists" on public.shopping_items for delete
  using (public.is_list_member(shopping_list_id) and public.is_active_shopping_list(shopping_list_id));

alter table public.shopping_lists replica identity full;
alter table public.shopping_items replica identity full;
alter publication supabase_realtime add table public.shopping_lists;
alter publication supabase_realtime add table public.shopping_items;
