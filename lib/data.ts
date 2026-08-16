import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Household, HouseholdMember, Profile, PurchaseHistoryItem, ShoppingItem, ShoppingList, ItemDraft } from "@/lib/types";

export type { ItemDraft } from "@/lib/types";

const listColumns = "id, household_id, title, status, note, created_by, completed_by, created_at, updated_at, completed_at";
const itemColumns = "id, shopping_list_id, name, quantity, unit, category, note, status, is_purchased, added_by, purchased_by, created_at, updated_at, purchased_at";

type SupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
let cleanupStartedAt = 0;
let cleanupPromise: Promise<void> | null = null;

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

export async function getHousehold(userId: string): Promise<Household | null> {
  const supabase = await createSupabaseServerClient();
  void cleanupOldData(supabase);
  const { data } = await supabase.from("household_members").select("households(id, name, access_code, owner_id, created_at)").eq("user_id", userId).limit(1).maybeSingle();
  return (data?.households as Household | null | undefined) ?? null;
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

export async function createHouseholdForFirstUser() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_main_household");
  if (error) throw new Error(error.message.includes("already exists") ? "La casa ya existe. Únete usando su código de acceso." : error.message);
  return data as Household;
}

export async function joinHouseholdByAccessCode(accessCode: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("join_household_by_code", { p_access_code: accessCode.trim().toUpperCase() });
  if (error) throw new Error(error.message.includes("not found") ? "El código de acceso no existe." : error.message);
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
