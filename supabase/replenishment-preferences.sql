-- Preferencias explícitas para las sugerencias de reposición del hogar.
create table if not exists public.household_replenishment_preferences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  normalized_name text not null,
  canonical_name text not null,
  enabled boolean not null default true,
  preferred_interval_days integer check (preferred_interval_days is null or preferred_interval_days between 2 and 365),
  snoozed_until timestamptz,
  created_by uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now(),
  unique (household_id, normalized_name)
);

create index if not exists household_replenishment_preferences_lookup
  on public.household_replenishment_preferences(household_id, normalized_name);

alter table public.household_replenishment_preferences enable row level security;

drop policy if exists household_replenishment_preferences_select on public.household_replenishment_preferences;
create policy household_replenishment_preferences_select on public.household_replenishment_preferences
  for select to authenticated using (public.is_household_member(household_id));

drop policy if exists household_replenishment_preferences_insert on public.household_replenishment_preferences;
create policy household_replenishment_preferences_insert on public.household_replenishment_preferences
  for insert to authenticated with check (created_by = (select auth.uid()) and public.is_household_member(household_id));

drop policy if exists household_replenishment_preferences_update on public.household_replenishment_preferences;
create policy household_replenishment_preferences_update on public.household_replenishment_preferences
  for update to authenticated using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

grant select, insert, update on public.household_replenishment_preferences to authenticated;
