import type { AuthUser, Household, HouseholdMember, ItemDraft, PurchaseHistoryItem, PurchaseStatus, ShoppingItem, ShoppingList } from "./types";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options?.headers }, credentials: "include" });
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "No se pudo completar la solicitud.");
  return payload;
}

export async function getCurrentUser() {
  return (await request<{ user: AuthUser | null }>("/api/auth")).user;
}

export async function signIn(email: string, password: string) {
  return request<{ user: AuthUser }>("/api/auth", { method: "POST", body: JSON.stringify({ mode: "login", email, password }) });
}

export async function signUp(email: string, password: string) {
  return request<{ user: AuthUser; needsEmailConfirmation: boolean }>("/api/auth", { method: "POST", body: JSON.stringify({ mode: "signup", email, password }) });
}

export async function signOut() { await request("/api/auth", { method: "DELETE" }); }

export async function getHousehold() {
  return request<{ user: AuthUser; household: Household | null; members: HouseholdMember[] }>("/api/household");
}

export async function createHousehold() {
  return request<{ household: Household }>("/api/household", { method: "POST", body: JSON.stringify({ action: "create" }) });
}

export async function joinHousehold(accessCode: string) {
  return request<{ household: Household }>("/api/household", { method: "POST", body: JSON.stringify({ action: "join", accessCode }) });
}

export async function updateHouseholdName(name: string) {
  return (await request<{ household: Household }>("/api/household", { method: "PATCH", body: JSON.stringify({ name }) })).household;
}

export async function updateDisplayName(displayName: string) {
  return (await request<{ user: AuthUser }>("/api/auth", { method: "PATCH", body: JSON.stringify({ displayName }) })).user;
}

export async function getActiveList() { return request<{ user: AuthUser; household: Household | null; list: ShoppingList | null }>("/api/list"); }
export async function getHistory() { return request<{ user: AuthUser; household: Household | null; lists: ShoppingList[]; purchases: PurchaseHistoryItem[] }>("/api/list?kind=history"); }
export async function listCompleted() { return (await getHistory()).lists; }
export async function getPurchaseHistory() { return (await getHistory()).purchases; }
export async function getItems(listId: string, includePurchased = false) { return (await request<{ items: ShoppingItem[] }>(`/api/items?listId=${encodeURIComponent(listId)}&includePurchased=${includePurchased}`)).items; }
export async function addItem(listId: string, draft: ItemDraft) { return (await request<{ item: ShoppingItem }>("/api/items", { method: "POST", body: JSON.stringify({ listId, draft }) })).item; }
export async function updateItem(itemId: string, changes: Partial<ItemDraft>) { return (await request<{ item: ShoppingItem }>("/api/items", { method: "PATCH", body: JSON.stringify({ itemId, changes }) })).item; }
export async function setItemPurchased(itemId: string, purchasedAt = new Date().toISOString()) { return (await request<{ item: ShoppingItem }>("/api/items", { method: "PATCH", body: JSON.stringify({ itemId, action: "toggle", purchasedAt }) })).item; }
export async function setItemStatus(itemId: string, status: PurchaseStatus, changedAt = new Date().toISOString()) { return (await request<{ item: ShoppingItem }>("/api/items", { method: "PATCH", body: JSON.stringify({ itemId, action: "status", status, changedAt }) })).item; }
export async function removeItem(itemId: string) { await request("/api/items?itemId=" + encodeURIComponent(itemId), { method: "DELETE" }); }
export async function completeList(listId: string) { await request("/api/list", { method: "POST", body: JSON.stringify({ action: "complete", listId }) }); }
export async function reuseList(sourceListId: string) { return (await request<{ list: ShoppingList }>("/api/list", { method: "POST", body: JSON.stringify({ action: "reuse", sourceListId }) })).list; }
