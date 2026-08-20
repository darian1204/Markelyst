-- Ejecutar una sola vez en un proyecto que ya tenía schema.sql.
-- Para instalaciones nuevas, este bloque ya está incluido en schema.sql.

create table if not exists public.household_product_preferences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  normalized_name text not null,
  canonical_name text not null,
  preferred_brand text,
  preferred_retailer text check (preferred_retailer in ('walmart', 'alsuper')),
  preferred_package_quantity numeric,
  preferred_package_unit text,
  excluded_brands text[] not null default '{}',
  created_by uuid not null references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now(),
  unique (household_id, normalized_name)
);

create table if not exists public.shopping_price_snapshots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  normalized_product_name text not null,
  retailer text not null check (retailer in ('walmart', 'alsuper')),
  source_url text not null,
  title text not null,
  brand text,
  package_quantity numeric,
  package_unit text,
  price numeric(10, 2) not null check (price >= 0),
  promo_price numeric(10, 2) check (promo_price is null or promo_price >= 0),
  availability text not null default 'unknown' check (availability in ('available', 'unavailable', 'unknown')),
  captured_at timestamptz not null default now(),
  confidence numeric(4, 3) not null default 0 check (confidence >= 0 and confidence <= 1)
);

create table if not exists public.shopping_estimates (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  shopping_list_id uuid not null references public.shopping_lists(id) on delete cascade,
  status text not null check (status in ('ready', 'partial', 'unavailable')),
  minimum_total numeric(10, 2),
  estimated_total numeric(10, 2),
  maximum_total numeric(10, 2),
  priced_items integer not null default 0,
  total_items integer not null default 0,
  currency text not null default 'MXN' check (currency = 'MXN'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.shopping_estimate_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.shopping_estimates(id) on delete cascade,
  shopping_item_id uuid not null references public.shopping_items(id) on delete cascade,
  retailer text check (retailer in ('walmart', 'alsuper')),
  matched_title text,
  source_url text,
  unit_price numeric(10, 2),
  line_total numeric(10, 2),
  price_per_base_unit numeric(10, 4),
  captured_at timestamptz,
  confidence numeric(4, 3) not null default 0 check (confidence >= 0 and confidence <= 1),
  status text not null check (status in ('priced', 'unavailable', 'not_found')),
  history_average_30d numeric(10, 2),
  history_min_30d numeric(10, 2),
  unique (estimate_id, shopping_item_id)
);

create index if not exists household_product_preferences_lookup on public.household_product_preferences(household_id, normalized_name);
create index if not exists shopping_price_snapshots_lookup on public.shopping_price_snapshots(household_id, normalized_product_name, captured_at desc);
create index if not exists shopping_estimates_list_created on public.shopping_estimates(shopping_list_id, created_at desc);
create index if not exists shopping_estimate_items_estimate on public.shopping_estimate_items(estimate_id, status);

alter table public.household_product_preferences enable row level security;
alter table public.shopping_price_snapshots enable row level security;
alter table public.shopping_estimates enable row level security;
alter table public.shopping_estimate_items enable row level security;

drop policy if exists household_product_preferences_select on public.household_product_preferences;
create policy household_product_preferences_select on public.household_product_preferences for select to authenticated using (public.is_household_member(household_id));
drop policy if exists household_product_preferences_insert on public.household_product_preferences;
create policy household_product_preferences_insert on public.household_product_preferences for insert to authenticated with check (created_by = auth.uid() and public.is_household_member(household_id));
drop policy if exists household_product_preferences_update on public.household_product_preferences;
create policy household_product_preferences_update on public.household_product_preferences for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists household_product_preferences_delete on public.household_product_preferences;
create policy household_product_preferences_delete on public.household_product_preferences for delete to authenticated using (public.is_household_member(household_id));

drop policy if exists shopping_price_snapshots_select on public.shopping_price_snapshots;
create policy shopping_price_snapshots_select on public.shopping_price_snapshots for select to authenticated using (public.is_household_member(household_id));
drop policy if exists shopping_price_snapshots_insert on public.shopping_price_snapshots;
create policy shopping_price_snapshots_insert on public.shopping_price_snapshots for insert to authenticated with check (public.is_household_member(household_id));

drop policy if exists shopping_estimates_select on public.shopping_estimates;
create policy shopping_estimates_select on public.shopping_estimates for select to authenticated using (public.is_household_member(household_id));
drop policy if exists shopping_estimates_insert on public.shopping_estimates;
create policy shopping_estimates_insert on public.shopping_estimates for insert to authenticated with check (public.is_household_member(household_id));

drop policy if exists shopping_estimate_items_select on public.shopping_estimate_items;
create policy shopping_estimate_items_select on public.shopping_estimate_items for select to authenticated using (exists (select 1 from public.shopping_estimates where id = estimate_id and public.is_household_member(household_id)));
drop policy if exists shopping_estimate_items_insert on public.shopping_estimate_items;
create policy shopping_estimate_items_insert on public.shopping_estimate_items for insert to authenticated with check (exists (select 1 from public.shopping_estimates where id = estimate_id and public.is_household_member(household_id)));

grant select, insert, update, delete on public.household_product_preferences to authenticated;
grant select, insert on public.shopping_price_snapshots to authenticated;
grant select, insert on public.shopping_estimates to authenticated;
grant select, insert on public.shopping_estimate_items to authenticated;
