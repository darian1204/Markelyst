import { NextResponse } from "next/server";
import { findProductAliases, getHousehold, getReplenishmentPreferences, listPurchaseHistory, searchHouseholdProducts } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { parseItemsWithAi, isAiEnabled } from "@/lib/server/openai";
import { cleanCapturedProductName, combineProductNotes, estimateProductConfidence, extractExplicitProductDetails, extractVariantNote, inferProductDetails, normalizeProductName, parseLocalProducts, searchGlobalProductCatalog, shouldUseAiForProductText, splitProductText } from "@/lib/product-utils";
import type { AiItem, AliasSuggestion, HouseholdProduct, ItemDraft } from "@/lib/types";
import { buildPreviousPurchaseDrafts, buildReplenishmentSuggestions, classifyRoutineReplenishmentRequest } from "@/lib/replenishment";

export const runtime = "nodejs";

function toAiItem(draft: ItemDraft): AiItem {
  return { ...draft, quantity: draft.quantity ?? "1", confidence: estimateProductConfidence(draft.name) };
}

function fromCatalog(entry: string, product: HouseholdProduct): AiItem {
  const explicit = extractExplicitProductDetails(entry);
  const variant = extractVariantNote(entry, product.canonical_name, product.matched_alias);
  return {
    name: product.canonical_name,
    quantity: explicit?.quantity ?? product.default_quantity,
    unit: explicit?.unit ?? product.default_unit,
    category: product.default_category,
    note: combineProductNotes(product.default_note, variant),
    confidence: 0.98,
    catalog_product_id: product.id,
    matched_alias: product.matched_alias,
  };
}

function uniqueItems(items: AiItem[], existingNames: string[]) {
  const names = new Set(existingNames.map(normalizeProductName));
  return items.filter((item) => {
    const key = normalizeProductName(item.name);
    if (!key || names.has(key)) return false;
    names.add(key);
    return true;
  }).slice(0, 20);
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  try {
    const body = await request.json() as { text?: unknown; mode?: unknown; existingItems?: unknown };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const mode = body.mode === "correct" ? "correct" : "parse";
    if (!text) return NextResponse.json({ error: "Escribe al menos un producto." }, { status: 400 });
    if (text.length > 500) return NextResponse.json({ error: "La frase puede tener hasta 500 caracteres." }, { status: 400 });
    const rawEntries = splitProductText(text);
    if (rawEntries.length > 20) return NextResponse.json({ error: "Puedes interpretar hasta 20 productos por solicitud." }, { status: 400 });
    const sourceEntries = rawEntries;

    const existingNames = Array.isArray(body.existingItems)
      ? body.existingItems.slice(0, 100).flatMap((entry) => typeof entry === "object" && entry && typeof (entry as { name?: unknown }).name === "string" && (entry as { status?: unknown }).status !== "purchased" ? [(entry as { name: string }).name.slice(0, 120)] : [])
      : [];
    const household = await getHousehold(user.id);
    const routineIntent = classifyRoutineReplenishmentRequest(text);
    if (household && routineIntent) {
      const activeItems = Array.isArray(body.existingItems) ? body.existingItems.flatMap((entry) => typeof entry === "object" && entry && typeof (entry as { name?: unknown }).name === "string" ? [{ name: (entry as { name: string }).name, status: (entry as { status?: unknown }).status === "purchased" ? "purchased" as const : "pending" as const }] : []) : [];
      const purchases = await listPurchaseHistory(household.id);
      if (routineIntent === "previous") {
        const previous = buildPreviousPurchaseDrafts(purchases, activeItems).map((draft) => ({ ...draft, quantity: draft.quantity ?? "1", confidence: 0.95, needs_review: true } satisfies AiItem));
        return NextResponse.json({ items: previous, needs_review: true, used_ai: false, message: previous.length ? "Encontré lo que compraron en la ocasión más reciente. Revísalo antes de agregar." : "No encontré productos de la compra anterior que falten en la lista actual.", alias_suggestions: [] } satisfies { items: AiItem[]; needs_review: boolean; used_ai: boolean; message: string; alias_suggestions: AliasSuggestion[] });
      }
      const preferences = await getReplenishmentPreferences(household.id);
      const routine = buildReplenishmentSuggestions(purchases, activeItems, preferences).map((suggestion) => ({ ...suggestion, quantity: suggestion.quantity ?? "1", confidence: suggestion.confidence === "high" ? 0.95 : 0.82, needs_review: true } satisfies AiItem));
      return NextResponse.json({ items: routine, needs_review: true, used_ai: false, message: routine.length ? "Preparé un borrador usando compras reales de tu casa. Revísalo antes de agregar." : "Todavía no hay suficiente historial para saber qué es “lo de siempre” sin adivinar.", alias_suggestions: [] } satisfies { items: AiItem[]; needs_review: boolean; used_ai: boolean; message: string; alias_suggestions: AliasSuggestion[] });
    }
    const catalogByEntry = await Promise.all(sourceEntries.map(async (entry) => {
      const cleanedEntry = cleanCapturedProductName(entry);
      if (household) {
        try {
          const householdProduct = (await searchHouseholdProducts(household.id, cleanedEntry)).at(0);
          if (householdProduct) return householdProduct;
        } catch { /* continúa con el catálogo general y el fallback local */ }
      }
      return searchGlobalProductCatalog(cleanedEntry).at(0) ?? null;
    }));
    const catalogItems = sourceEntries.map((entry, index) => catalogByEntry[index] ? fromCatalog(entry, catalogByEntry[index] as HouseholdProduct) : toAiItem(parseLocalProducts(entry)[0] ?? { name: cleanCapturedProductName(entry), ...inferProductDetails(entry) }));
    const allCatalogMatched = catalogByEntry.length > 0 && catalogByEntry.every(Boolean);
    let items = catalogItems;
    let needsReview = catalogItems.some((item) => item.confidence < 0.85);
    let usedAi = false;
    let message: string | undefined;

    if (!allCatalogMatched && (mode === "correct" || shouldUseAiForProductText(text))) {
      try {
        const catalogContext = catalogByEntry.filter((entry): entry is HouseholdProduct => Boolean(entry));
        const aiResult = await parseItemsWithAi(text, mode, catalogContext);
        if (aiResult) {
          items = aiResult.items;
          needsReview = aiResult.needs_review || items.some((item) => item.confidence < 0.85);
          usedAi = true;
        } else {
          message = "No pude interpretar todo automáticamente. Puedes agregarlo manualmente.";
        }
      } catch (error) {
        console.warn("ai.parse fallback", error instanceof Error ? error.name : "unknown", "local_items", catalogItems.length);
        message = "No pude interpretar todo automáticamente. Puedes agregarlo manualmente.";
      }
    }

    let aliasSuggestions: AliasSuggestion[] = [];
    if (household) {
      try {
        aliasSuggestions = await findProductAliases(household.id, sourceEntries.map(cleanCapturedProductName));
      } catch (error) { console.warn("ai.alias lookup skipped", error instanceof Error ? error.name : "unknown"); }
    }

    const finalItems = uniqueItems(items, existingNames);
    if (sourceEntries.length === finalItems.length) {
      finalItems.forEach((item, index) => {
        const alias = cleanCapturedProductName(sourceEntries[index] ?? "").trim();
        if (!alias || normalizeProductName(alias) === normalizeProductName(item.name) || aliasSuggestions.some((suggestion) => normalizeProductName(suggestion.alias) === normalizeProductName(alias))) return;
        aliasSuggestions.push({ alias: alias.toLocaleLowerCase(), canonical_name: item.name, quantity: item.quantity, unit: item.unit, category: item.category });
      });
    }

    return NextResponse.json({
      items: finalItems,
      needs_review: needsReview,
      used_ai: usedAi,
      message: message ?? (!isAiEnabled() && (mode === "correct" || shouldUseAiForProductText(text)) && !allCatalogMatched ? "No pude interpretar todo automáticamente. Puedes agregarlo manualmente." : undefined),
      alias_suggestions: aliasSuggestions,
    });
  } catch (error) {
    console.warn("ai.parse request failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "No pude interpretar el texto. Puedes agregarlo manualmente." }, { status: 500 });
  }
}
