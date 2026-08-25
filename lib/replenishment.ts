import type { ItemCategory, ItemDraft, PurchaseHistoryItem, ReplenishmentPreference, ReplenishmentSuggestion, ShoppingItem } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeProductName(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export type RoutineReplenishmentIntent = "recurring" | "previous";

export function classifyRoutineReplenishmentRequest(value: string): RoutineReplenishmentIntent | null {
  const normalized = normalizeProductName(value)
    .replace(/[¿?¡!.,;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+por favor$/, "");
  const request = normalized.replace(/^(?:agrega(?:r)?|pon|prepara(?:r)?|haz|hacer|repite|repetir|quiero|necesito|compra)\s+/, "");
  if (/^(?:(?:lo|el mandado|la lista|la compra)\s+)?(?:de\s+)?(?:siempre|costumbre|cada semana)$/.test(request)) return "recurring";
  if (/^(?:lo|lo mismo)(?:\s+(?:de|que))?\s+(?:la\s+)?(?:ve[sz]\s+pasada|ultima\s+ve[sz]|ultima\s+compra|lista\s+anterior|mandado\s+anterior|compra\s+anterior|anterior)$/.test(request)) return "previous";
  if (/^(?:la lista|el mandado|la compra)(?:\s+de\s+la)?\s+(?:ve[sz]\s+pasada|pasad[ao]|anterior|ultima)$/.test(request)) return "previous";
  return null;
}

export function isRoutineReplenishmentRequest(value: string) {
  return classifyRoutineReplenishmentRequest(value) !== null;
}

function displayProductName(value: string) {
  const trimmed = value.trim();
  return trimmed ? `${trimmed.charAt(0).toLocaleUpperCase()}${trimmed.slice(1)}` : trimmed;
}

type PurchaseLike = Pick<PurchaseHistoryItem, "name" | "quantity" | "unit" | "category" | "note" | "purchased_at">;
type PreferenceLike = Pick<ReplenishmentPreference, "normalized_name" | "enabled" | "preferred_interval_days" | "snoozed_until">;

export function buildPreviousPurchaseDrafts(
  purchases: PurchaseLike[],
  activeItems: Array<Pick<ShoppingItem, "name" | "status">> = [],
  maxGapMs = 6 * 60 * 60 * 1000,
): ItemDraft[] {
  const ordered = purchases
    .filter((purchase) => purchase.purchased_at && Number.isFinite(new Date(purchase.purchased_at).getTime()))
    .sort((a, b) => new Date(b.purchased_at as string).getTime() - new Date(a.purchased_at as string).getTime());
  if (!ordered.length) return [];
  const occasion = [ordered[0] as PurchaseLike];
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = occasion.at(-1) as PurchaseLike;
    const candidate = ordered[index] as PurchaseLike;
    if (new Date(previous.purchased_at as string).getTime() - new Date(candidate.purchased_at as string).getTime() > maxGapMs) break;
    occasion.push(candidate);
  }
  const activeNames = new Set(activeItems.filter((item) => item.status !== "purchased").map((item) => normalizeProductName(item.name)));
  const seen = new Set<string>();
  return occasion.flatMap((purchase) => {
    const key = normalizeProductName(purchase.name);
    if (!key || activeNames.has(key) || seen.has(key)) return [];
    seen.add(key);
    return [{ name: displayProductName(purchase.name), quantity: purchase.quantity?.trim() || "1", unit: purchase.unit.trim() || "pieza", category: purchase.category, note: purchase.note?.trim() || "" }];
  }).slice(0, 20);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] as number : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function utcDay(value: string) {
  const date = new Date(value);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function mostCommon<T extends string>(values: T[], fallback: T): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
}

export function buildReplenishmentSuggestions(
  purchases: PurchaseLike[],
  activeItems: Array<Pick<ShoppingItem, "name" | "status">> = [],
  preferences: PreferenceLike[] = [],
  now = new Date(),
): ReplenishmentSuggestion[] {
  const activeNames = new Set(activeItems.filter((item) => item.status !== "purchased").map((item) => normalizeProductName(item.name)));
  const preferenceMap = new Map(preferences.map((preference) => [preference.normalized_name, preference]));
  const groups = new Map<string, PurchaseLike[]>();

  for (const purchase of purchases) {
    if (!purchase.purchased_at) continue;
    const key = normalizeProductName(purchase.name);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), purchase]);
  }

  return [...groups.entries()].flatMap(([normalizedName, entries]) => {
    const preference = preferenceMap.get(normalizedName);
    if (activeNames.has(normalizedName) || preference?.enabled === false) return [];
    if (preference?.snoozed_until && new Date(preference.snoozed_until) > now) return [];

    const ordered = [...entries].sort((a, b) => new Date(a.purchased_at as string).getTime() - new Date(b.purchased_at as string).getTime());
    const purchaseDays = [...new Set(ordered.map((entry) => utcDay(entry.purchased_at as string)))];
    if (purchaseDays.length < 2) return [];

    const intervals = purchaseDays.slice(1).map((day, index) => Math.max(1, Math.round((day - (purchaseDays[index] as number)) / DAY_MS)));
    // Una racha corta de compras no debe convertirse en una sugerencia diaria agresiva.
    const learnedInterval = Math.max(3, Math.min(90, Math.round(median(intervals))));
    const typicalInterval = preference?.preferred_interval_days ?? learnedInterval;
    const lastPurchase = purchaseDays.at(-1) as number;
    const daysSinceLast = Math.max(0, Math.floor((now.getTime() - lastPurchase) / DAY_MS));
    if (daysSinceLast / typicalInterval < 0.75) return [];

    const recent = ordered.at(-1) as PurchaseLike;
    const variation = intervals.length > 1 ? Math.max(...intervals) - Math.min(...intervals) : typicalInterval;
    const confidence = purchaseDays.length >= 4 && variation <= Math.max(3, typicalInterval * 0.5) ? "high" as const : "medium" as const;
    const name = displayProductName(mostCommon(ordered.map((entry) => entry.name.trim()), recent.name.trim()));
    const quantity = mostCommon(ordered.map((entry) => entry.quantity?.trim() || "1"), recent.quantity?.trim() || "1");
    const unit = mostCommon(ordered.map((entry) => entry.unit.trim() || "pieza"), recent.unit.trim() || "pieza");
    const category = mostCommon(ordered.map((entry) => entry.category), recent.category) as ItemCategory;
    const note = mostCommon(ordered.map((entry) => entry.note?.trim() || ""), recent.note?.trim() || "");
    const reason = `Lo compraron ${purchaseDays.length} veces; suele volver cada ${typicalInterval} días y han pasado ${daysSinceLast}.`;

    return [{ name, normalized_name: normalizedName, quantity, unit, category, note, purchase_count: purchaseDays.length, typical_interval_days: typicalInterval, days_since_last_purchase: daysSinceLast, confidence, reason }];
  }).sort((a, b) => {
    const aRatio = a.days_since_last_purchase / a.typical_interval_days;
    const bRatio = b.days_since_last_purchase / b.typical_interval_days;
    return bRatio - aRatio || b.purchase_count - a.purchase_count || a.name.localeCompare(b.name, "es");
  }).slice(0, 8);
}
