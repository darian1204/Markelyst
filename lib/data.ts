import "server-only";

import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Household, HouseholdMember, Profile, PurchaseHistoryItem, ShoppingItem, ShoppingList, ItemDraft, AliasSuggestion, HistorySummaryData, ItemCategory, ProductAlias, HouseholdProduct, HouseholdProductInput, HouseholdProductPreference, HouseholdProductPreferenceInput, PriceSnapshot, PriceSnapshotInput, ReplenishmentPreference, ShoppingEstimate, ShoppingEstimateItem, ShoppingEstimateItemInput } from "@/lib/types";
import { combineProductNotes, normalizeProductName } from "@/lib/product-utils";

export type { ItemDraft } from "@/lib/types";

const listColumns = "id, household_id, title, status, note, created_by, completed_by, created_at, updated_at, completed_at";
const itemColumns = "id, shopping_list_id, name, quantity, unit, category, note, status, is_purchased, added_by, purchased_by, created_at, updated_at, purchased_at";
const productAliasColumns = "id, household_id, alias, canonical_name, normalized_name, quantity, unit, category, default_note, usage_count, last_used_at, updated_at, created_by, created_at";
const preferenceColumns = "id, household_id, normalized_name, canonical_name, preferred_brand, preferred_retailer, preferred_package_quantity, preferred_package_unit, excluded_brands, created_by, updated_at";
const snapshotColumns = "id, household_id, normalized_product_name, retailer, source_url, title, brand, package_quantity, package_unit, price, promo_price, availability, captured_at, confidence";
const estimateColumns = "id, shopping_list_id, status, minimum_total, estimated_total, maximum_total, priced_items, total_items, currency, created_at, expires_at";
const estimateItemColumns = "id, estimate_id, shopping_item_id, retailer, matched_title, source_url, unit_price, line_total, price_per_base_unit, captured_at, confidence, status, history_average_30d, history_min_30d";
const replenishmentPreferenceColumns = "id, household_id, normalized_name, canonical_name, enabled, preferred_interval_days, snoozed_until, created_by, updated_at";
export const ACTIVE_HOUSEHOLD_COOKIE = "markelyst-active-household";

type SupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
const HISTORY_SUMMARY_CACHE_MS = 24 * 60 * 60 * 1000;
let cleanupStartedAt = 0;
let cleanupPromise: Promise<void> | null = null;
const historySummaryCache = new Map<string, { expiresAt: number; data: HistorySummaryData }>();

async function cleanupOldData(supabase: SupabaseClient) {
  const now = Date.now();
  if (cleanupPromise || now - cleanupStartedAt < CLEANUP_INTERVAL_MS) return;
  cleanupStartedAt = now;
  cleanupPromise = Promise.resolve(supabase.rpc("cleanup_old_shopping_data")).then(() => undefined).catch(() => undefined).finally(() => { cleanupPromise = null; });
}

async function profilesById(supabase: SupabaseClient, ids: (string | null | undefined)[]) {
  const uniqueIds = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!uniqueIds.length) return new Map<string, Profile>();
  const { data } = await supabase.from("profiles").select("id, display_name").in("id", uniqueIds);
  return new Map((data ?? []).map((profile) => [profile.id, profile as Profile]));
}

async function listWithProfiles(supabase: SupabaseClient, row: ShoppingList) {
  return listWithProfileMap(row, await profilesById(supabase, [row.created_by, row.completed_by]));
}

function listWithProfileMap(row: ShoppingList, profiles: Map<string, Profile>) {
  return {
    ...row,
    created_by_profile: profiles.get(row.created_by),
    completed_by_profile: row.completed_by ? profiles.get(row.completed_by) ?? null : null,
  };
}

async function itemWithProfiles(supabase: SupabaseClient, row: ShoppingItem) {
  return itemWithProfileMap(row, await profilesById(supabase, [row.added_by, row.purchased_by]));
}

function itemWithProfileMap(row: ShoppingItem, profiles: Map<string, Profile>) {
  return {
    ...row,
    is_purchased: Boolean(row.is_purchased),
    added_by_profile: profiles.get(row.added_by),
    purchased_by_profile: row.purchased_by ? profiles.get(row.purchased_by) ?? null : null,
  };
}

export async function getHouseholds(userId: string): Promise<Household[]> {
  const supabase = await createSupabaseServerClient();
  void cleanupOldData(supabase);
  const { data, error } = await supabase.from("household_members").select("households(id, name, access_code, owner_id, created_at), created_at").eq("user_id", userId).order("created_at");
  if (error) throw error;
  return (data ?? []).flatMap((entry) => {
    const relation = entry.households as unknown;
    if (Array.isArray(relation)) return relation.filter((item): item is Household => Boolean(item)) as Household[];
    return relation ? [relation as Household] : [];
  });
}

export async function getHousehold(userId: string, preferredHouseholdId?: string): Promise<Household | null> {
  const households = await getHouseholds(userId);
  let requestedId = preferredHouseholdId;
  if (!requestedId) {
    try { requestedId = (await cookies()).get(ACTIVE_HOUSEHOLD_COOKIE)?.value; } catch { /* fuera de una request de Next */ }
  }
  return households.find((household) => household.id === requestedId) ?? households[0] ?? null;
}

export async function getMembers(householdId: string): Promise<HouseholdMember[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("household_members").select("household_id, user_id, role, created_at").eq("household_id", householdId).order("created_at");
  if (error) throw error;
  const profiles = await profilesById(supabase, (data ?? []).map((member) => member.user_id));
  return (data ?? []).map((member) => {
    const profile = profiles.get(member.user_id);
    return { household_id: member.household_id, id: member.user_id, display_name: profile?.display_name ?? null, role: member.role, created_at: member.created_at } as HouseholdMember;
  });
}

export async function createHouseholdForUser(name = "Mi casa") {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_household", { p_name: name.trim().slice(0, 60) || "Mi casa" });
  if (error) throw new Error(error.message);
  return data as Household;
}

export async function joinHouseholdByAccessCode(accessCode: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("join_household_by_code", { p_access_code: accessCode.trim().toUpperCase() });
  if (error) throw new Error(error.message.includes("not found") ? "El código de acceso no existe." : error.message);
  return data as Household;
}

export async function regenerateHouseholdAccessCode(householdId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("regenerate_household_access_code", { p_household_id: householdId });
  if (error) throw error;
  return data as Household;
}

export async function getOrCreateActiveList(householdId: string, userId: string): Promise<ShoppingList> {
  const supabase = await createSupabaseServerClient();
  const { data: active, error } = await supabase.from("shopping_lists").select(listColumns).eq("household_id", householdId).eq("status", "active").limit(1).maybeSingle();
  if (error) throw error;
  if (active) return listWithProfiles(supabase, active as ShoppingList);

  const now = new Date().toISOString();
  const list = {
    household_id: householdId,
    title: `Mandado del ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" }).format(new Date())}`,
    status: "active" as const,
    note: null,
    created_by: userId,
    completed_by: null,
    created_at: now,
    updated_at: now,
    completed_at: null,
  };
  const inserted = await supabase.from("shopping_lists").insert(list).select(listColumns).single();
  if (inserted.error?.code === "23505") {
    const retry = await supabase.from("shopping_lists").select(listColumns).eq("household_id", householdId).eq("status", "active").single();
    if (retry.error) throw retry.error;
    return listWithProfiles(supabase, retry.data as ShoppingList);
  }
  if (inserted.error) throw inserted.error;
  return listWithProfiles(supabase, inserted.data as ShoppingList);
}

export async function getItems(listId: string, includePurchased = true): Promise<ShoppingItem[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("shopping_items").select(itemColumns).eq("shopping_list_id", listId).order("is_purchased", { ascending: true }).order("created_at", { ascending: true });
  if (!includePurchased) query = query.eq("status", "pending");
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as ShoppingItem[];
  const profiles = await profilesById(supabase, rows.flatMap((row) => [row.added_by, row.purchased_by]));
  return rows.map((row) => itemWithProfileMap(row, profiles));
}

export async function addItem(listId: string, userId: string, draft: ItemDraft) {
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase.from("shopping_items").insert({ shopping_list_id: listId, ...draft, status: "pending", is_purchased: false, added_by: userId, purchased_by: null, created_at: now, updated_at: now, purchased_at: null }).select(itemColumns).single();
  if (error) throw error;
  await supabase.from("shopping_lists").update({ updated_at: now }).eq("id", listId);
  return itemWithProfiles(supabase, data as ShoppingItem);
}

export async function updateItem(itemId: string, changes: Partial<ItemDraft>) {
  const allowed = Object.fromEntries(Object.entries(changes).filter(([key, value]) => ["name", "quantity", "unit", "category", "note"].includes(key) && value !== undefined));
  const supabase = await createSupabaseServerClient();
  if (!Object.keys(allowed).length) {
    const current = await supabase.from("shopping_items").select(itemColumns).eq("id", itemId).single();
    if (current.error) throw current.error;
    return itemWithProfiles(supabase, current.data as ShoppingItem);
  }
  const { data, error } = await supabase.from("shopping_items").update({ ...allowed, updated_at: new Date().toISOString() }).eq("id", itemId).select(itemColumns).single();
  if (error) throw error;
  return itemWithProfiles(supabase, data as ShoppingItem);
}

export async function setItemPurchased(itemId: string, userId: string, purchasedAt: string) {
  const supabase = await createSupabaseServerClient();
  const current = await supabase.from("shopping_items").select("status, is_purchased").eq("id", itemId).single();
  if (current.error) throw new Error("Producto no encontrado.");
  const purchased = current.data.status ? current.data.status !== "purchased" : !Boolean(current.data.is_purchased);
  const { data, error } = await supabase.from("shopping_items").update({ status: purchased ? "purchased" : "pending", is_purchased: purchased, purchased_at: purchased ? purchasedAt : null, purchased_by: purchased ? userId : null, updated_at: new Date().toISOString() }).eq("id", itemId).select(itemColumns).single();
  if (error) throw error;
  return itemWithProfiles(supabase, data as ShoppingItem);
}

export async function setItemStatus(itemId: string, userId: string, status: "pending" | "purchased" | "omitted", changedAt: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("shopping_items").update({ status, is_purchased: status === "purchased", purchased_at: status === "purchased" ? changedAt : null, purchased_by: status === "purchased" ? userId : null, updated_at: changedAt }).eq("id", itemId).select(itemColumns).single();
  if (error) throw error;
  return itemWithProfiles(supabase, data as ShoppingItem);
}

export async function removeItem(itemId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("shopping_items").delete().eq("id", itemId);
  if (error) throw error;
}

export async function completeList(listId: string, userId: string) {
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("shopping_lists").update({ status: "completed", completed_at: now, completed_by: userId, updated_at: now }).eq("id", listId).eq("status", "active");
  if (error) throw error;
}

export async function listCompleted(householdId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("shopping_lists").select(listColumns).eq("household_id", householdId).eq("status", "completed").order("completed_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as ShoppingList[];
  const profiles = await profilesById(supabase, rows.flatMap((row) => [row.created_by, row.completed_by]));
  return rows.map((row) => listWithProfileMap(row, profiles));
}

export async function listPurchaseHistory(householdId: string): Promise<PurchaseHistoryItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("shopping_items").select(`${itemColumns}, shopping_lists!inner(title, household_id)`).eq("shopping_lists.household_id", householdId).eq("status", "purchased").not("purchased_at", "is", null).order("purchased_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as (ShoppingItem & { shopping_lists?: { title?: string } | { title?: string }[] })[];
  const profiles = await profilesById(supabase, rows.flatMap((row) => [row.added_by, row.purchased_by]));
  return rows.map((row) => {
    const list = Array.isArray(row.shopping_lists) ? row.shopping_lists[0] : row.shopping_lists;
    const item = itemWithProfileMap(row, profiles);
    return { ...item, list_title: list?.title ?? "Lista" } as PurchaseHistoryItem;
  });
}

export async function getReplenishmentPreferences(householdId: string): Promise<ReplenishmentPreference[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("household_replenishment_preferences").select(replenishmentPreferenceColumns).eq("household_id", householdId);
  if (error) throw error;
  return (data ?? []) as ReplenishmentPreference[];
}

export async function upsertReplenishmentPreference(householdId: string, userId: string, input: { canonical_name: string; enabled?: boolean; preferred_interval_days?: number | null; snoozed_until?: string | null }) {
  const supabase = await createSupabaseServerClient();
  const normalizedName = normalizeProductName(input.canonical_name);
  const { data, error } = await supabase.from("household_replenishment_preferences").upsert({
    household_id: householdId,
    normalized_name: normalizedName,
    canonical_name: input.canonical_name.trim(),
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    ...(input.preferred_interval_days !== undefined ? { preferred_interval_days: input.preferred_interval_days } : {}),
    ...(input.snoozed_until !== undefined ? { snoozed_until: input.snoozed_until } : {}),
    created_by: userId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "household_id,normalized_name" }).select(replenishmentPreferenceColumns).single();
  if (error) throw error;
  return data as ReplenishmentPreference;
}

export async function reuseList(sourceListId: string, householdId: string, userId: string) {
  const sourceItems = await getItems(sourceListId);
  const activeList = await getOrCreateActiveList(householdId, userId);
  const currentItems = await getItems(activeList.id);
  const currentNames = new Set(currentItems.map((item) => item.name.trim().toLocaleLowerCase()));
  const now = new Date().toISOString();
  const rows = sourceItems.flatMap((item) => {
    const key = item.name.trim().toLocaleLowerCase();
    if (currentNames.has(key)) return [];
    currentNames.add(key);
    return [{ shopping_list_id: activeList.id, name: item.name, quantity: item.quantity, unit: item.unit, category: item.category, note: item.note ?? "", status: "pending", is_purchased: false, added_by: userId, purchased_by: null, created_at: now, updated_at: now, purchased_at: null }];
  });
  if (rows.length) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("shopping_items").insert(rows);
    if (error) throw error;
  }
  return activeList;
}

export async function updateHouseholdName(householdId: string, name: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("households").update({ name }).eq("id", householdId).select("id, name, access_code, owner_id, created_at").single();
  if (error) throw error;
  return data as Household;
}

export async function updateUserDisplayName(userId: string, displayName: string) {
  const supabase = await createSupabaseServerClient();
  const { error: authError } = await supabase.auth.updateUser({ data: { display_name: displayName } });
  if (authError) throw authError;
  const { data, error } = await supabase.from("profiles").update({ display_name: displayName }).eq("id", userId).select("id, email, display_name").single();
  if (error) throw error;
  return data;
}

export async function getListHouseholdId(listId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("shopping_lists").select("household_id").eq("id", listId).maybeSingle();
  return data?.household_id as string | undefined;
}

export async function getItemHouseholdId(itemId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("shopping_items").select("shopping_lists!inner(household_id)").eq("id", itemId).maybeSingle();
  const list = (data as { shopping_lists?: { household_id: string } | { household_id: string }[] } | null)?.shopping_lists;
  return (Array.isArray(list) ? list[0]?.household_id : list?.household_id) as string | undefined;
}

export async function findProductAliases(householdId: string, aliases: string[]): Promise<AliasSuggestion[]> {
  const normalizedAliases = [...new Set(aliases.map((alias) => alias.trim().toLocaleLowerCase()).filter(Boolean))];
  if (!normalizedAliases.length) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("product_aliases").select("alias, canonical_name, quantity, unit, category").eq("household_id", householdId).in("alias", normalizedAliases);
  if (error) throw error;
  return (data ?? []) as AliasSuggestion[];
}

export async function createProductAlias(householdId: string, userId: string, alias: string, canonicalName: string, quantity: string, unit: string, category: ItemCategory): Promise<ProductAlias> {
  const supabase = await createSupabaseServerClient();
  const normalizedAlias = alias.trim().toLocaleLowerCase();
  const normalizedCanonical = normalizeProductName(canonicalName);
  const { data, error } = await supabase.from("product_aliases").insert({ household_id: householdId, alias: normalizedAlias, canonical_name: canonicalName.trim(), normalized_name: normalizedCanonical, quantity: quantity.trim() || "1", unit: unit.trim() || "pieza", category, default_note: "", created_by: userId }).select(productAliasColumns).maybeSingle();
  if (!error && data) return data as ProductAlias;
  if (error?.code === "23505") {
    const existing = await supabase.from("product_aliases").select(productAliasColumns).eq("household_id", householdId).eq("alias", normalizedAlias).single();
    if (existing.error) throw existing.error;
    return existing.data as ProductAlias;
  }
  throw error ?? new Error("No se pudo guardar el alias.");
}

function productFromAliasRow(row: Record<string, unknown>, matchedAlias?: string): HouseholdProduct {
  return {
    id: String(row.id),
    canonical_name: String(row.canonical_name),
    normalized_name: String(row.normalized_name || normalizeProductName(String(row.canonical_name))),
    default_quantity: String(row.quantity || "1"),
    default_unit: String(row.unit || "pieza"),
    default_category: row.category as ItemCategory,
    default_note: String(row.default_note || ""),
    usage_count: Number(row.usage_count || 0),
    last_used_at: typeof row.last_used_at === "string" ? row.last_used_at : null,
    ...(matchedAlias ? { matched_alias: matchedAlias } : {}),
  };
}

function catalogScore(row: Record<string, unknown>, query: string) {
  const canonical = normalizeProductName(String(row.canonical_name || ""));
  const normalized = normalizeProductName(String(row.normalized_name || row.canonical_name || ""));
  const alias = normalizeProductName(String(row.alias || ""));
  if (canonical === query || normalized === query || alias === query) return 0;
  if (canonical.startsWith(query) || normalized.startsWith(query)) return 1;
  if (alias.startsWith(query)) return 2;
  if (canonical.includes(query) || normalized.includes(query) || alias.includes(query)) return 3;
  return 99;
}

export async function searchHouseholdProducts(householdId: string, query: string): Promise<HouseholdProduct[]> {
  const normalizedQuery = normalizeProductName(query);
  if (normalizedQuery.length < 2) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("product_aliases").select(productAliasColumns).eq("household_id", householdId).order("usage_count", { ascending: false }).order("last_used_at", { ascending: false, nullsFirst: false }).limit(100);
  if (error) throw error;
  const seen = new Set<string>();
  return (data ?? [])
    .map((row) => row as Record<string, unknown>)
    .map((row) => ({ row, score: catalogScore(row, normalizedQuery) }))
    .filter(({ score }) => score < 99)
    .sort((a, b) => a.score - b.score || Number(b.row.usage_count || 0) - Number(a.row.usage_count || 0) || String(b.row.last_used_at || "").localeCompare(String(a.row.last_used_at || "")))
    .flatMap(({ row }) => {
      const key = String(row.normalized_name || normalizeProductName(String(row.canonical_name || "")));
      if (seen.has(key)) return [];
      seen.add(key);
      return [productFromAliasRow(row, String(row.alias || ""))];
    })
    .slice(0, 5);
}

export async function upsertHouseholdProduct(householdId: string, userId: string, input: HouseholdProductInput): Promise<HouseholdProduct> {
  const supabase = await createSupabaseServerClient();
  const canonicalName = input.canonical_name.trim();
  const normalizedCanonical = normalizeProductName(canonicalName);
  const alias = input.alias.trim() || canonicalName;
  const normalizedAlias = normalizeProductName(alias);
  const now = new Date().toISOString();
  const existingRows = await supabase.from("product_aliases").select(productAliasColumns).eq("household_id", householdId).eq("normalized_name", normalizedCanonical).order("usage_count", { ascending: false }).limit(20);
  if (existingRows.error) throw existingRows.error;
  const current = (existingRows.data ?? [])[0] as Record<string, unknown> | undefined;
  const usageCount = Number(current?.usage_count || 0) + 1;
  const base = { canonical_name: canonicalName, normalized_name: normalizedCanonical, quantity: input.quantity.trim() || "1", unit: input.unit.trim() || "pieza", category: input.category, default_note: combineProductNotes(String(current?.default_note || ""), input.note.trim()), updated_at: now };
  let canonicalRow: Record<string, unknown> | null = null;
  if (current?.id) {
    const updated = await supabase.from("product_aliases").update({ ...base, usage_count: usageCount, last_used_at: now }).eq("id", current.id).select(productAliasColumns).single();
    if (updated.error) throw updated.error;
    canonicalRow = updated.data as Record<string, unknown>;
  } else {
    const inserted = await supabase.from("product_aliases").insert({ household_id: householdId, alias: normalizedCanonical, ...base, usage_count: usageCount, last_used_at: now, created_by: userId }).select(productAliasColumns).single();
    if (inserted.error?.code === "23505") {
      const retry = await supabase.from("product_aliases").select(productAliasColumns).eq("household_id", householdId).eq("normalized_name", normalizedCanonical).limit(1).single();
      if (retry.error) throw retry.error;
      const updated = await supabase.from("product_aliases").update({ ...base, usage_count: Number(retry.data.usage_count || 0) + 1, last_used_at: now }).eq("id", retry.data.id).select(productAliasColumns).single();
      if (updated.error) throw updated.error;
      canonicalRow = updated.data as Record<string, unknown>;
    } else {
      if (inserted.error) throw inserted.error;
      canonicalRow = inserted.data as Record<string, unknown>;
    }
  }
  if (normalizedAlias !== normalizedCanonical) {
    const aliasRow = await supabase.from("product_aliases").upsert({ household_id: householdId, alias: normalizedAlias, ...base, usage_count: 0, created_by: userId }, { onConflict: "household_id,alias", ignoreDuplicates: false }).select(productAliasColumns).single();
    if (aliasRow.error) throw aliasRow.error;
  }
  return productFromAliasRow(canonicalRow ?? base, alias);
}

export async function getHistorySummaryData(householdId: string, refresh = false): Promise<HistorySummaryData> {
  const cached = historySummaryCache.get(householdId);
  if (!refresh && cached && cached.expiresAt > Date.now()) return cached.data;

  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("shopping_items").select("name, category, purchased_at, shopping_lists!inner(household_id)").eq("shopping_lists.household_id", householdId).eq("status", "purchased").gte("purchased_at", since).not("purchased_at", "is", null);
  if (error) throw error;

  const byCategory: Partial<Record<ItemCategory, number>> = {};
  const byProduct = new Map<string, { name: string; count: number }>();
  for (const row of (data ?? []) as Array<{ name?: string; category?: ItemCategory }>) {
    if (row.category) byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
    const name = row.name?.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const current = byProduct.get(key);
    byProduct.set(key, { name: current?.name ?? name, count: (current?.count ?? 0) + 1 });
  }
  const summary: HistorySummaryData = {
    period: "30_days",
    totalPurchases: data?.length ?? 0,
    byCategory,
    frequentProducts: [...byProduct.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es")).slice(0, 8),
  };
  historySummaryCache.set(householdId, { expiresAt: Date.now() + HISTORY_SUMMARY_CACHE_MS, data: summary });
  return summary;
}

export async function getHouseholdProductPreferences(householdId: string): Promise<HouseholdProductPreference[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("household_product_preferences").select(preferenceColumns).eq("household_id", householdId).order("canonical_name");
  if (error) throw error;
  return (data ?? []) as HouseholdProductPreference[];
}

export async function upsertHouseholdProductPreference(householdId: string, userId: string, input: HouseholdProductPreferenceInput): Promise<HouseholdProductPreference> {
  const supabase = await createSupabaseServerClient();
  const normalizedName = normalizeProductName(input.canonical_name);
  const { data, error } = await supabase.from("household_product_preferences").upsert({
    household_id: householdId,
    normalized_name: normalizedName,
    canonical_name: input.canonical_name.trim(),
    preferred_brand: input.preferred_brand.trim() || null,
    preferred_retailer: input.preferred_retailer || null,
    preferred_package_quantity: input.preferred_package_quantity,
    preferred_package_unit: input.preferred_package_unit.trim() || null,
    excluded_brands: input.excluded_brands.map((brand) => brand.trim()).filter(Boolean).slice(0, 8),
    created_by: userId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "household_id,normalized_name" }).select(preferenceColumns).single();
  if (error) throw error;
  return data as HouseholdProductPreference;
}

export async function deleteHouseholdProductPreference(householdId: string, preferenceId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("household_product_preferences").delete().eq("id", preferenceId).eq("household_id", householdId);
  if (error) throw error;
}

export async function savePriceSnapshots(householdId: string, snapshots: PriceSnapshotInput[]): Promise<PriceSnapshot[]> {
  if (!snapshots.length) return [];
  const supabase = await createSupabaseServerClient();
  const rows = snapshots.map((snapshot) => ({ ...snapshot, household_id: householdId, captured_at: snapshot.captured_at ?? new Date().toISOString() }));
  const { data, error } = await supabase.from("shopping_price_snapshots").insert(rows).select(snapshotColumns);
  if (error) throw error;
  return (data ?? []) as PriceSnapshot[];
}

export async function getRecentPriceSnapshots(householdId: string, normalizedNames: string[], days = 30): Promise<PriceSnapshot[]> {
  const names = [...new Set(normalizedNames.filter(Boolean))];
  if (!names.length) return [];
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("shopping_price_snapshots").select(snapshotColumns).eq("household_id", householdId).in("normalized_product_name", names).gte("captured_at", since).order("captured_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as PriceSnapshot[];
}

export async function createShoppingEstimate(householdId: string, listId: string, estimate: Omit<ShoppingEstimate, "id" | "shopping_list_id" | "items" | "created_at" | "expires_at" | "message"> & { expires_at: string }, items: ShoppingEstimateItemInput[]): Promise<ShoppingEstimate> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("shopping_estimates").insert({ household_id: householdId, shopping_list_id: listId, status: estimate.status, minimum_total: estimate.minimum_total, estimated_total: estimate.estimated_total, maximum_total: estimate.maximum_total, priced_items: estimate.priced_items, total_items: estimate.total_items, currency: estimate.currency, expires_at: estimate.expires_at }).select(estimateColumns).single();
  if (error) throw error;
  if (items.length) {
    const { error: itemsError } = await supabase.from("shopping_estimate_items").insert(items.map((item) => ({ ...item, estimate_id: data.id })));
    if (itemsError) throw itemsError;
  }
  return getShoppingEstimate(householdId, data.id);
}

export async function getShoppingEstimate(householdId: string, estimateId: string): Promise<ShoppingEstimate> {
  const supabase = await createSupabaseServerClient();
  const { data: estimate, error } = await supabase.from("shopping_estimates").select(estimateColumns).eq("id", estimateId).eq("household_id", householdId).single();
  if (error) throw error;
  const { data: itemRows, error: itemsError } = await supabase.from("shopping_estimate_items").select(`${estimateItemColumns}, shopping_items(id, name, quantity, unit, category)`).eq("estimate_id", estimateId).order("id", { ascending: true });
  if (itemsError) throw itemsError;
  const items = (itemRows ?? []).map((row) => {
    const relation = (row as { shopping_items?: ShoppingEstimateItem["shopping_item"] | ShoppingEstimateItem["shopping_item"][] }).shopping_items;
    return { ...row, shopping_item: Array.isArray(relation) ? relation[0] : relation } as ShoppingEstimateItem;
  });
  return { ...(estimate as ShoppingEstimate), items };
}

export async function getShoppingPriceHistory(householdId: string, normalizedName: string, days = 30): Promise<PriceSnapshot[]> {
  return getRecentPriceSnapshots(householdId, [normalizedName], days);
}
