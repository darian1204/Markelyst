import type { AiItem, HistorySummaryData, ItemCategory } from "@/lib/types";

const categories = ["frutas_y_verduras", "lacteos", "carnes", "despensa", "bebidas", "limpieza", "higiene", "otros"] as const;

const categorySet = new Set<ItemCategory>(categories);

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

export function buildLocalHistorySummary(data: HistorySummaryData) {
  if (!data.totalPurchases) return "Todavía no hay suficientes datos para generar un resumen.";
  const topCategory = Object.entries(data.byCategory).sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))[0]?.[0];
  const frequent = data.frequentProducts.slice(0, 4).map((item) => item.name).join(", ");
  return `En los últimos 30 días registraste ${data.totalPurchases} compra${data.totalPurchases === 1 ? "" : "s"}.${frequent ? ` Los productos más frecuentes fueron ${frequent}.` : ""}${topCategory ? ` La categoría más frecuente fue ${topCategory.replaceAll("_", " ")}.` : ""}`;
}
