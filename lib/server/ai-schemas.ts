import type { AiItem, HistoryCleanupSuggestion, HistorySummaryData, ItemCategory, PurchaseHistoryItem } from "@/lib/types";

const categories = ["frutas_y_verduras", "lacteos", "carnes", "despensa", "bebidas", "limpieza", "higiene", "otros"] as const;

const categorySet = new Set<ItemCategory>(categories);

function normalizeProductName(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function displayProductName(value: string) {
  const trimmed = value.trim();
  return trimmed ? `${trimmed.charAt(0).toLocaleUpperCase()}${trimmed.slice(1)}` : trimmed;
}

const cleanupCategoryKeywords: Partial<Record<ItemCategory, string[]>> = {
  frutas_y_verduras: ["aguacate", "cebolla", "fruta", "jitomate", "lechuga", "limon", "manzana", "papa", "platano", "tomate", "verdura", "zanahoria"],
  lacteos: ["leche", "queso", "yogur", "crema", "mantequilla", "huevo"],
  carnes: ["carne", "pollo", "pescado", "jamon", "salchicha", "res", "cerdo"],
  despensa: ["arroz", "frijol", "pasta", "cereal", "harina", "azucar", "aceite", "atun", "pan", "tortilla", "cafe"],
  bebidas: ["agua", "jugo", "refresco", "coca", "cerveza", "vino", "te"],
  limpieza: ["jabon", "detergente", "cloro", "suavizante", "esponja", "limpiador", "servilleta"],
  higiene: ["shampoo", "champu", "pasta dental", "cepillo", "desodorante", "toalla", "panal"],
};

function inferCleanupCategory(name: string): ItemCategory {
  const normalized = normalizeProductName(name);
  for (const [category, keywords] of Object.entries(cleanupCategoryKeywords) as [ItemCategory, string[]][]) {
    if (keywords.some((keyword) => normalized.includes(keyword))) return category;
  }
  return "otros";
}

export const aiItemSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    quantity: { type: "string" },
    unit: { type: "string" },
    category: { type: "string", enum: categories },
    note: { type: "string" },
    confidence: { type: "number" },
  },
  required: ["name", "quantity", "unit", "category", "note", "confidence"],
} as const;

export const parseItemsSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    items: { type: "array", maxItems: 20, items: aiItemSchema },
    needs_review: { type: "boolean" },
  },
  required: ["items", "needs_review"],
} as const;

export const historySummarySchema = {
  type: "object",
  additionalProperties: false,
  properties: { summary: { type: "string" } },
  required: ["summary"],
} as const;

const cleanupDraftSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    quantity: { type: ["string", "null"] },
    unit: { type: "string" },
    category: { type: "string", enum: categories },
    note: { type: "string" },
  },
  required: ["name", "quantity", "unit", "category", "note"],
} as const;

export const historyCleanupSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    suggestions: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          item_id: { type: "string" },
          proposed: cleanupDraftSchema,
          reason: { type: "string" },
          confidence: { type: "number" },
        },
        required: ["item_id", "proposed", "reason", "confidence"],
      },
    },
  },
  required: ["suggestions"],
} as const;

export function validateAiItems(value: unknown): AiItem[] | null {
  if (!value || typeof value !== "object" || !Array.isArray((value as { items?: unknown }).items)) return null;
  const items = (value as { items: unknown[] }).items;
  if (items.length > 20) return null;
  const parsed: AiItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") return null;
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.name !== "string" || !candidate.name.trim() || candidate.name.length > 120) return null;
    if (typeof candidate.quantity !== "string" || candidate.quantity.length > 30) return null;
    if (typeof candidate.unit !== "string" || candidate.unit.length > 30) return null;
    if (typeof candidate.category !== "string" || !categorySet.has(candidate.category as ItemCategory)) return null;
    if (typeof candidate.note !== "string" || candidate.note.length > 160) return null;
    if (typeof candidate.confidence !== "number" || !Number.isFinite(candidate.confidence)) return null;
    parsed.push({
      name: candidate.name.trim(),
      quantity: candidate.quantity.trim() || "1",
      unit: candidate.unit.trim() || "pieza",
      category: candidate.category as ItemCategory,
      note: candidate.note.trim(),
      confidence: Math.max(0, Math.min(1, candidate.confidence)),
    });
  }
  return parsed;
}

export function validateHistorySummary(value: unknown) {
  if (!value || typeof value !== "object" || typeof (value as { summary?: unknown }).summary !== "string") return null;
  const summary = (value as { summary: string }).summary.trim();
  return summary && summary.length <= 600 ? summary : null;
}

function draftFromHistory(item: PurchaseHistoryItem) {
  return { name: item.name, quantity: item.quantity, unit: item.unit, category: item.category, note: item.note ?? "" };
}

export function validateHistoryCleanup(value: unknown, items: PurchaseHistoryItem[]): HistoryCleanupSuggestion[] | null {
  if (!value || typeof value !== "object" || !Array.isArray((value as { suggestions?: unknown }).suggestions)) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const suggestions: HistoryCleanupSuggestion[] = [];
  for (const raw of (value as { suggestions: unknown[] }).suggestions.slice(0, 8)) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Record<string, unknown>;
    const item = typeof candidate.item_id === "string" ? byId.get(candidate.item_id) : undefined;
    const proposed = candidate.proposed;
    // Una sugerencia semánticamente inválida no debe descartar las demás correcciones útiles del lote.
    if (!item || !proposed || typeof proposed !== "object") continue;
    const draft = proposed as Record<string, unknown>;
    if (typeof draft.name !== "string" || !draft.name.trim() || draft.name.length > 120) continue;
    if (draft.quantity !== null && typeof draft.quantity !== "string") continue;
    if (typeof draft.unit !== "string" || !draft.unit.trim() || draft.unit.length > 30) continue;
    if (typeof draft.category !== "string" || !categorySet.has(draft.category as ItemCategory)) continue;
    if (typeof draft.note !== "string" || draft.note.length > 160) continue;
    if (typeof candidate.reason !== "string" || !candidate.reason.trim() || candidate.reason.length > 220) continue;
    if (typeof candidate.confidence !== "number" || candidate.confidence < 0.7 || candidate.confidence > 1) continue;
    const current = draftFromHistory(item);
    const next = { name: draft.name.trim(), quantity: typeof draft.quantity === "string" ? draft.quantity.trim() || null : null, unit: draft.unit.trim(), category: draft.category as ItemCategory, note: draft.note.trim() };
    if (JSON.stringify(current) === JSON.stringify(next)) continue;
    suggestions.push({ item_id: item.id, current, proposed: next, reason: candidate.reason.trim(), confidence: candidate.confidence });
  }
  return suggestions;
}

export function buildLocalHistoryCleanup(items: PurchaseHistoryItem[]): HistoryCleanupSuggestion[] {
  const byNormalized = new Map<string, PurchaseHistoryItem[]>();
  for (const item of items) {
    const key = normalizeProductName(item.name);
    byNormalized.set(key, [...(byNormalized.get(key) ?? []), item]);
  }
  const canonicalByNormalized = new Map([...byNormalized.entries()].map(([key, entries]) => {
    const counts = new Map<string, number>();
    entries.forEach((entry) => counts.set(entry.name.trim(), (counts.get(entry.name.trim()) ?? 0) + 1));
    return [key, displayProductName([...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? entries[0]?.name ?? "")];
  }));

  return items.flatMap((item) => {
    const current = draftFromHistory(item);
    const canonicalName = canonicalByNormalized.get(normalizeProductName(item.name)) ?? item.name.trim();
    const inferredCategory = inferCleanupCategory(canonicalName);
    const proposed = {
      ...current,
      name: canonicalName,
      category: current.category === "otros" && inferredCategory !== "otros" ? inferredCategory : current.category,
    };
    if (JSON.stringify(current) === JSON.stringify(proposed)) return [];
    const reasons = [];
    if (current.name !== proposed.name) reasons.push("unificar el nombre usado en compras anteriores");
    if (current.category !== proposed.category) reasons.push("corregir una categoría genérica");
    return [{ item_id: item.id, current, proposed, reason: `Sugerencia local para ${reasons.join(" y ")}.`, confidence: 0.82 }];
  }).sort((a, b) => Number(b.current.category !== b.proposed.category) - Number(a.current.category !== a.proposed.category)).slice(0, 8);
}

export function buildLocalHistorySummary(data: HistorySummaryData) {
  if (!data.totalPurchases) return "Todavía no hay suficientes datos para generar un resumen.";
  const topCategory = Object.entries(data.byCategory).sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))[0]?.[0];
  const frequent = data.frequentProducts.slice(0, 4).map((item) => item.name).join(", ");
  return `En los últimos 30 días registraste ${data.totalPurchases} compra${data.totalPurchases === 1 ? "" : "s"}.${frequent ? ` Los productos más frecuentes fueron ${frequent}.` : ""}${topCategory ? ` La categoría más frecuente fue ${topCategory.replaceAll("_", " ")}.` : ""}`;
}
