import { NextResponse } from "next/server";
import { createShoppingEstimate, getHousehold, getHouseholdProductPreferences, getItems, getListHouseholdId, getRecentPriceSnapshots, savePriceSnapshots } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { calculateLineTotal, isPriceSearchEnabled, retailers, searchRetailerPrices, type PriceOffer } from "@/lib/server/prices";
import { normalizeProductName } from "@/lib/product-utils";
import type { PriceRetailer, PriceSnapshot, PriceSnapshotInput, ShoppingBudgetScenario, ShoppingItem } from "@/lib/types";

export const runtime = "nodejs";

type Candidate = { offer: PriceOffer; lineTotal: number; pricePerBaseUnit: number };

async function withConcurrency<T, R>(entries: T[], limit: number, worker: (entry: T) => Promise<R>) {
  const results: R[] = [];
  let cursor = 0;
  async function run() {
    while (cursor < entries.length) {
      const index = cursor++;
      results[index] = await worker(entries[index] as T);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, entries.length) }, () => run()));
  return results;
}

function average(values: number[]) {
  return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;
}

function snapshotToOffer(snapshot: PriceSnapshot): PriceOffer {
  return {
    retailer: snapshot.retailer,
    source_url: snapshot.source_url,
    title: snapshot.title,
    brand: snapshot.brand,
    package_quantity: snapshot.package_quantity,
    package_unit: snapshot.package_unit,
    price: snapshot.price,
    promo_price: snapshot.promo_price,
    availability: snapshot.availability,
    confidence: snapshot.confidence,
  };
}

function historyStats(item: ShoppingItem, snapshots: PriceSnapshot[]) {
  const totals = snapshots.flatMap((snapshot) => {
    const calculation = calculateLineTotal(item, snapshotToOffer(snapshot));
    return calculation ? [calculation.lineTotal] : [];
  });
  return { average: totals.length ? Number((totals.reduce((sum, value) => sum + value, 0) / totals.length).toFixed(2)) : null, minimum: totals.length ? Math.min(...totals) : null };
}

function buildScenario(id: ShoppingBudgetScenario["id"], label: string, description: string, items: ShoppingItem[], candidatesByItem: Map<string, Candidate[]>, retailer?: PriceRetailer): ShoppingBudgetScenario | null {
  const selected = items.flatMap((item) => {
    const candidates = (candidatesByItem.get(item.id) ?? []).filter((candidate) => !retailer || candidate.offer.retailer === retailer);
    const cheapest = [...candidates].sort((a, b) => a.lineTotal - b.lineTotal)[0];
    return cheapest ? [cheapest] : [];
  });
  if (!selected.length) return null;
  return { id, label, description, total: Number(selected.reduce((sum, entry) => sum + entry.lineTotal, 0).toFixed(2)), priced_items: selected.length, total_items: items.length };
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  try {
    const body = await request.json() as { listId?: unknown; refresh?: unknown };
    const listId = typeof body.listId === "string" ? body.listId : "";
    const refresh = body.refresh === true;
    if (!listId) return NextResponse.json({ error: "Lista no especificada." }, { status: 400 });
    const household = await getHousehold(user.id);
    if (!household || await getListHouseholdId(listId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });

    const allItems = await getItems(listId, true);
    const items = allItems.filter((item) => item.status !== "purchased");
    if (!items.length) return NextResponse.json({ error: "Agrega productos pendientes antes de calcular el presupuesto." }, { status: 400 });

    const preferences = await getHouseholdProductPreferences(household.id);
    const preferenceMap = new Map(preferences.map((preference) => [preference.normalized_name, preference]));
    const normalizedNames = items.map((item) => normalizeProductName(item.name));
    const history = await getRecentPriceSnapshots(household.id, normalizedNames, 30);
    const historyByName = new Map<string, PriceSnapshot[]>();
    history.forEach((snapshot) => historyByName.set(snapshot.normalized_product_name, [...(historyByName.get(snapshot.normalized_product_name) ?? []), snapshot]));

    const jobs = items.flatMap((item) => retailers.map((retailer) => ({ item, retailer })));
    const searched = isPriceSearchEnabled()
      ? await withConcurrency(jobs, 8, async ({ item, retailer }) => {
        const cachedForRetailer = (historyByName.get(normalizeProductName(item.name)) ?? []).some((snapshot) => snapshot.retailer === retailer.id);
        if (!refresh && cachedForRetailer) return [] as PriceOffer[];
        const preference = preferenceMap.get(normalizeProductName(item.name));
        try { return await searchRetailerPrices(item, retailer, preference); }
        catch (error) { console.warn("price.search skipped", retailer.id, error instanceof Error ? error.name : "unknown"); return [] as PriceOffer[]; }
      })
      : jobs.map(() => [] as PriceOffer[]);

    const freshOfferRows = searched.flatMap((offers, index) => offers.map((offer) => ({ offer, item: jobs[index]?.item })));
    if (freshOfferRows.length) {
      const snapshotInputs: PriceSnapshotInput[] = freshOfferRows.flatMap(({ offer, item }) => item ? [{
        normalized_product_name: normalizeProductName(item.name),
        retailer: offer.retailer,
        source_url: offer.source_url,
        title: offer.title,
        brand: offer.brand,
        package_quantity: offer.package_quantity,
        package_unit: offer.package_unit,
        price: offer.price,
        promo_price: offer.promo_price,
        availability: offer.availability,
        confidence: offer.confidence,
      }] : []);
      try { await savePriceSnapshots(household.id, snapshotInputs); }
      catch (error) { console.warn("price.snapshot skipped", error instanceof Error ? error.name : "unknown"); }
    }

    const itemRanges = new Map<string, { minimum: number; maximum: number }>();
    const candidatesByItem = new Map<string, Candidate[]>();
    const estimateItems = items.map((item) => {
      const preference = preferenceMap.get(normalizeProductName(item.name));
      const retailerOrder = preference?.preferred_retailer ? [preference.preferred_retailer, ...retailers.map((entry) => entry.id).filter((id) => id !== preference.preferred_retailer)] : retailers.map((entry) => entry.id);
      const offers = retailerOrder.flatMap((retailer) => {
        const jobIndex = jobs.findIndex((job) => job.item.id === item.id && job.retailer.id === retailer);
        return searched[jobIndex] ?? [];
      });
      const cachedOffers = (historyByName.get(normalizeProductName(item.name)) ?? []).map(snapshotToOffer);
      const sourceOffers = [...offers, ...cachedOffers].filter((offer, index, all) => all.findIndex((candidate) => candidate.source_url === offer.source_url) === index);
      const candidates: Candidate[] = sourceOffers.flatMap((offer) => {
        const calculation = calculateLineTotal(item, offer);
        return calculation ? [{ offer, ...calculation }] : [];
      });
      candidatesByItem.set(item.id, candidates);
      if (!candidates.length) return {
        shopping_item_id: item.id,
        retailer: null,
        matched_title: null,
        source_url: null,
        unit_price: null,
        line_total: null,
        price_per_base_unit: null,
        captured_at: null,
        confidence: 0,
        status: "not_found" as const,
        history_average_30d: historyStats(item, historyByName.get(normalizeProductName(item.name)) ?? []).average,
        history_min_30d: historyStats(item, historyByName.get(normalizeProductName(item.name)) ?? []).minimum,
      };
      const totals = candidates.map((candidate) => candidate.lineTotal);
      const estimatedItemTotal = average(totals) ?? totals[0];
      const selected = [...candidates].sort((a, b) => Math.abs(a.lineTotal - estimatedItemTotal) - Math.abs(b.lineTotal - estimatedItemTotal))[0] as Candidate;
      itemRanges.set(item.id, { minimum: Math.min(...totals), maximum: Math.max(...totals) });
      const sourceSnapshot = (historyByName.get(normalizeProductName(item.name)) ?? []).find((snapshot) => snapshot.source_url === selected.offer.source_url);
      return {
        shopping_item_id: item.id,
        retailer: selected.offer.retailer,
        matched_title: selected.offer.title,
        source_url: selected.offer.source_url,
        unit_price: selected.offer.promo_price ?? selected.offer.price,
        line_total: estimatedItemTotal,
        price_per_base_unit: selected.pricePerBaseUnit,
        captured_at: sourceSnapshot?.captured_at ?? new Date().toISOString(),
        confidence: selected.offer.confidence,
        status: "priced" as const,
        history_average_30d: historyStats(item, historyByName.get(normalizeProductName(item.name)) ?? []).average,
        history_min_30d: historyStats(item, historyByName.get(normalizeProductName(item.name)) ?? []).minimum,
      };
    });

    const totals = estimateItems.flatMap((item) => item.line_total === null ? [] : [item.line_total]);
    const minimumTotal = totals.length ? Number([...itemRanges.values()].reduce((sum, range) => sum + range.minimum, 0).toFixed(2)) : null;
    const maximumTotal = totals.length ? Number([...itemRanges.values()].reduce((sum, range) => sum + range.maximum, 0).toFixed(2)) : null;
    const estimatedTotal = totals.length ? Number(totals.reduce((sum, value) => sum + value, 0).toFixed(2)) : null;
    const status = totals.length === items.length ? "ready" : totals.length ? "partial" : "unavailable";
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const estimate = await createShoppingEstimate(household.id, listId, { status, minimum_total: minimumTotal, estimated_total: estimatedTotal, maximum_total: maximumTotal, priced_items: totals.length, total_items: items.length, currency: "MXN", expires_at: expiresAt }, estimateItems);
    const scenarios = [
      buildScenario("cheapest_split", "Menor costo", "Combina el mejor precio encontrado por producto.", items, candidatesByItem),
      buildScenario("walmart", "Solo Walmart", "Evita una parada extra; puede quedar parcial.", items, candidatesByItem, "walmart"),
      buildScenario("alsuper", "Solo Alsuper", "Evita una parada extra; puede quedar parcial.", items, candidatesByItem, "alsuper"),
    ].filter((scenario): scenario is ShoppingBudgetScenario => Boolean(scenario));
    const message = !isPriceSearchEnabled()
      ? "No hay búsqueda de precios nuevos configurada; mostramos únicamente referencias guardadas."
      : !freshOfferRows.length && history.length
        ? "La actualización no encontró precios nuevos; usamos referencias guardadas de los últimos 30 días."
        : !freshOfferRows.length
          ? "No encontramos referencias confiables esta vez. Puedes reintentar sin perder tu lista."
          : undefined;
    return NextResponse.json({ ...estimate, scenarios, message });
  } catch (error) {
    console.warn("price.estimate failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "No se pudo calcular el presupuesto. La lista sigue disponible." }, { status: 500 });
  }
}
