import type { AiParseResponse, AliasSuggestion, AuthUser, Household, HouseholdMember, HistoryCleanupResponse, HistorySummaryResponse, ItemDraft, PurchaseHistoryItem, PurchaseStatus, ReplenishmentResponse, ShoppingItem, ShoppingList, ItemCategory, HouseholdProduct, HouseholdProductInput, HouseholdProductPreference, HouseholdProductPreferenceInput, ShoppingEstimate, PriceSnapshot } from "./types";
import { recordClientError } from "./error-log";

async function request<T>(url: string, options?: RequestInit, timeoutMs = 12_000): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: options?.signal ?? controller.signal, headers: { "Content-Type": "application/json", ...options?.headers }, credentials: "include" });
    const payload = await response.json().catch(() => ({})) as T & { error?: string };
    if (response.status === 401 && url !== "/api/auth") window.dispatchEvent(new Event("auth-expired"));
    if (!response.ok) throw new Error(payload.error ?? `No se pudo completar la solicitud (${response.status}).`);
    return payload;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      const timeoutError = new Error("La conexión tardó demasiado. Revisa internet e inténtalo de nuevo.");
      recordClientError(timeoutError, url);
      throw timeoutError;
    }
    if (error instanceof TypeError) {
      const networkError = new Error("No se pudo conectar. La app conservará lo que ya estaba cargado.");
      recordClientError(networkError, url);
      throw networkError;
    }
    recordClientError(error, url);
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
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
  return request<{ user: AuthUser; household: Household | null; households: Household[]; members: HouseholdMember[] }>("/api/household");
}

export async function createHousehold(name = "Mi casa") {
  return request<{ household: Household }>("/api/household", { method: "POST", body: JSON.stringify({ action: "create", name }) });
}

export async function joinHousehold(accessCode: string) {
  return request<{ household: Household }>("/api/household", { method: "POST", body: JSON.stringify({ action: "join", accessCode }) });
}

export async function switchHousehold(householdId: string) {
  return request<{ household: Household }>("/api/household", { method: "PATCH", body: JSON.stringify({ action: "switch", householdId }) });
}

export async function regenerateHouseholdToken() {
  return (await request<{ household: Household }>("/api/household", { method: "POST", body: JSON.stringify({ action: "regenerate-token" }) })).household;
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
export async function parseAiItems(text: string, existingItems: Array<Pick<ShoppingItem, "name" | "status">>, mode: "parse" | "correct" = "parse") {
  return request<AiParseResponse>("/api/ai/parse-items", { method: "POST", body: JSON.stringify({ text, mode, existingItems }) }, 20_000);
}
export async function getRealtimeTranscriptionToken() {
  return request<{ clientSecret: string }>("/api/ai/realtime-transcription-token", { method: "POST" });
}
export async function getProductAliases(text: string) {
  return request<{ suggestions: AliasSuggestion[] }>(`/api/ai/aliases?text=${encodeURIComponent(text)}`);
}
export async function saveProductAlias(input: { alias: string; canonical_name: string; quantity: string; unit: string; category: ItemCategory }) {
  return (await request<{ alias: unknown }>("/api/ai/aliases", { method: "POST", body: JSON.stringify(input) })).alias;
}
export async function searchHouseholdProducts(query: string, signal?: AbortSignal) {
  return (await request<{ products: HouseholdProduct[] }>(`/api/products/search?q=${encodeURIComponent(query)}`, { signal })).products;
}
export async function learnHouseholdProduct(input: HouseholdProductInput) {
  return (await request<{ product: HouseholdProduct }>("/api/products/learn", { method: "POST", body: JSON.stringify(input) })).product;
}
export async function getHistorySummary(refresh = false) {
  return request<HistorySummaryResponse>(`/api/ai/history-summary${refresh ? "?refresh=1" : ""}`);
}

export async function getReplenishmentSuggestions(listId: string) {
  return request<ReplenishmentResponse>("/api/shopping/replenishment", { method: "POST", body: JSON.stringify({ action: "suggest", listId }) }, 20_000);
}

export async function updateReplenishmentPreference(action: "disable" | "snooze" | "interval", canonicalName: string, intervalDays?: number) {
  return request("/api/shopping/replenishment", { method: "POST", body: JSON.stringify({ action, canonicalName, intervalDays }) });
}

export async function getHistoryCleanupSuggestions() {
  return request<HistoryCleanupResponse>("/api/ai/history-cleanup", { method: "POST" }, 25_000);
}

export async function getPricePreferences() {
  return (await request<{ preferences: HouseholdProductPreference[] }>("/api/household/preferences")).preferences;
}

export async function savePricePreference(input: HouseholdProductPreferenceInput) {
  return (await request<{ preference: HouseholdProductPreference }>("/api/household/preferences", { method: "POST", body: JSON.stringify(input) })).preference;
}

export async function deletePricePreference(id: string) {
  await request(`/api/household/preferences?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function estimateShoppingList(listId: string, refresh = false) {
  return request<ShoppingEstimate>("/api/shopping/estimate", { method: "POST", body: JSON.stringify({ listId, refresh }) }, 60_000);
}

export async function getPriceHistory(product: string, days = 30) {
  return (await request<{ snapshots: PriceSnapshot[] }>(`/api/shopping/price-history?product=${encodeURIComponent(product)}&days=${days}`)).snapshots;
}
