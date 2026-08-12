import type { SupabaseClient } from "@supabase/supabase-js";
import type { Household, HouseholdMember, ItemCategory, Profile, ShoppingItem, ShoppingList } from "./types";

export type ItemDraft = {
  name: string;
  quantity: string | null;
  unit: string;
  category: ItemCategory;
  note: string;
};

const listColumns = "id, household_id, title, status, note, created_by, completed_by, created_at, updated_at, completed_at";
const itemColumns = "id, shopping_list_id, name, quantity, unit, category, note, is_purchased, added_by, purchased_by, created_at, updated_at, purchased_at";

async function profilesFor(supabase: SupabaseClient, ids: string[]) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return new Map<string, Profile>();
  const result = await supabase.from("profiles").select("id, display_name").in("id", uniqueIds);
  if (result.error) throw result.error;
  return new Map(((result.data ?? []) as Profile[]).map((profile) => [profile.id, profile]));
}

function withItemProfiles(items: ShoppingItem[], profiles: Map<string, Profile>) {
  return items.map((item) => ({
    ...item,
    added_by_profile: profiles.get(item.added_by),
    purchased_by_profile: item.purchased_by ? profiles.get(item.purchased_by) ?? null : null,
  }));
}

function withListProfiles(lists: ShoppingList[], profiles: Map<string, Profile>) {
  return lists.map((list) => ({
    ...list,
    created_by_profile: profiles.get(list.created_by),
    completed_by_profile: list.completed_by ? profiles.get(list.completed_by) ?? null : null,
  }));
}

export async function getHousehold(supabase: SupabaseClient, userId: string): Promise<Household | null> {
  const membership = await supabase.from("household_members").select("household_id").eq("user_id", userId);
  if (membership.error) throw membership.error;
  const rows = membership.data ?? [];
  if (!rows.length) return null;
  if (rows.length > 1) throw new Error("Esta cuenta pertenece a más de una casa; corrige household_members antes de continuar.");
  const household = await supabase.from("households").select("id, name, access_code, owner_id, created_at").eq("id", rows[0].household_id).single();
  if (household.error) throw household.error;
  return household.data as Household;
}

export async function getCurrentUserId(supabase: SupabaseClient) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw error ?? new Error("Sesión no disponible");
  return user.id;
}

export async function createHouseholdForFirstUser(supabase: SupabaseClient) {
  const result = await supabase.rpc("create_household_for_first_user");
  if (result.error) throw result.error;
  return result.data as Household;
}

export async function joinHouseholdByAccessCode(supabase: SupabaseClient, accessCode: string) {
  const result = await supabase.rpc("join_household_by_access_code", { requested_code: accessCode.trim().toUpperCase() });
  if (result.error) throw result.error;
  return result.data as Household;
}

export async function getMembers(supabase: SupabaseClient, householdId: string): Promise<HouseholdMember[]> {
  const result = await supabase.from("household_members").select("household_id, user_id, role, created_at").eq("household_id", householdId).order("created_at");
  if (result.error) throw result.error;
  const rows = result.data ?? [];
  const profiles = await profilesFor(supabase, rows.map((row) => row.user_id));
  return rows.map((row) => ({ ...row, ...(profiles.get(row.user_id) ?? { display_name: null }), id: row.user_id })) as HouseholdMember[];
}

export async function getOrCreateActiveList(supabase: SupabaseClient, householdId: string): Promise<ShoppingList> {
  const result = await supabase.rpc("get_or_create_active_list", { target_household_id: householdId });
  if (result.error) throw result.error;
  return (await hydrateLists(supabase, [result.data as ShoppingList]))[0];
}

async function hydrateLists(supabase: SupabaseClient, lists: ShoppingList[]) {
  const profiles = await profilesFor(supabase, lists.flatMap((list) => [list.created_by, list.completed_by ?? ""]));
  return withListProfiles(lists, profiles);
}

export async function getItems(supabase: SupabaseClient, listId: string): Promise<ShoppingItem[]> {
  const result = await supabase.from("shopping_items").select(itemColumns).eq("shopping_list_id", listId).order("is_purchased", { ascending: true }).order("created_at", { ascending: true });
  if (result.error) throw result.error;
  const items = (result.data ?? []) as ShoppingItem[];
  const profiles = await profilesFor(supabase, items.flatMap((item) => [item.added_by, item.purchased_by ?? ""]));
  return withItemProfiles(items, profiles);
}

export async function addItem(supabase: SupabaseClient, listId: string, userId: string, draft: ItemDraft) {
  const result = await supabase.from("shopping_items").insert({ shopping_list_id: listId, added_by: userId, ...draft }).select(itemColumns).single();
  if (result.error) throw result.error;
  const items = await getItems(supabase, listId);
  return items.find((item) => item.id === result.data.id) ?? result.data as ShoppingItem;
}

export async function updateItem(supabase: SupabaseClient, itemId: string, changes: Partial<ItemDraft>) {
  const result = await supabase.from("shopping_items").update(changes).eq("id", itemId).select(itemColumns).single();
  if (result.error) throw result.error;
  return result.data as ShoppingItem;
}

export async function setItemPurchased(supabase: SupabaseClient, item: ShoppingItem, userId: string) {
  const isPurchased = !item.is_purchased;
  const result = await supabase.from("shopping_items").update({
    is_purchased: isPurchased,
    purchased_at: isPurchased ? new Date().toISOString() : null,
    purchased_by: isPurchased ? userId : null,
  }).eq("id", item.id).select(itemColumns).single();
  if (result.error) throw result.error;
  return result.data as ShoppingItem;
}

export async function removeItem(supabase: SupabaseClient, itemId: string) {
  const result = await supabase.from("shopping_items").delete().eq("id", itemId);
  if (result.error) throw result.error;
}

export async function completeList(supabase: SupabaseClient, listId: string, userId: string) {
  const result = await supabase.from("shopping_lists").update({ status: "completed", completed_at: new Date().toISOString(), completed_by: userId }).eq("id", listId);
  if (result.error) throw result.error;
}

export async function listCompleted(supabase: SupabaseClient, householdId: string) {
  const result = await supabase.from("shopping_lists").select(listColumns).eq("household_id", householdId).eq("status", "completed").order("completed_at", { ascending: false });
  if (result.error) throw result.error;
  return hydrateLists(supabase, (result.data ?? []) as ShoppingList[]);
}

export async function reuseList(supabase: SupabaseClient, sourceList: ShoppingList, userId: string) {
  const sourceItems = await getItems(supabase, sourceList.id);
  const activeList = await getOrCreateActiveList(supabase, sourceList.household_id);
  const currentItems = await getItems(supabase, activeList.id);
  const existingNames = new Set(currentItems.map((item) => item.name.trim().toLocaleLowerCase()));
  const itemsToCopy = sourceItems.filter((item) => {
    const key = item.name.trim().toLocaleLowerCase();
    if (existingNames.has(key)) return false;
    existingNames.add(key);
    return true;
  });
  if (itemsToCopy.length) {
    const result = await supabase.from("shopping_items").insert(itemsToCopy.map(({ name, quantity, unit, category, note }) => ({ shopping_list_id: activeList.id, name, quantity, unit, category, note, added_by: userId, is_purchased: false, purchased_by: null, purchased_at: null })));
    if (result.error) throw result.error;
  }
  return activeList;
}

export async function updateHouseholdName(supabase: SupabaseClient, householdId: string, name: string) {
  const result = await supabase.from("households").update({ name }).eq("id", householdId).select("id, name, access_code, owner_id, created_at").single();
  if (result.error) throw result.error;
  return result.data as Household;
}
