-- Ejecuta esta migración si ya tenías ListaMercado instalada.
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

create index if not exists product_aliases_household_alias
  on public.product_aliases(household_id, alias);
create index if not exists product_aliases_household_normalized
  on public.product_aliases(household_id, normalized_name, usage_count desc, last_used_at desc);

alter table public.product_aliases enable row level security;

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

grant select, insert, update, delete on public.product_aliases to authenticated;
