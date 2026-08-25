import { NextResponse } from "next/server";
import { getHousehold, getItems, getListHouseholdId, getReplenishmentPreferences, listPurchaseHistory, upsertReplenishmentPreference } from "@/lib/data";
import { buildReplenishmentSuggestions } from "@/lib/replenishment";
import { getSessionUser } from "@/lib/server/auth";
import type { ReplenishmentResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });

  try {
    const body = await request.json() as { action?: unknown; listId?: unknown; canonicalName?: unknown; intervalDays?: unknown };
    const action = typeof body.action === "string" ? body.action : "suggest";
    const canonicalName = typeof body.canonicalName === "string" ? body.canonicalName.trim() : "";

    if (action !== "suggest") {
      if (!canonicalName || canonicalName.length > 120) return NextResponse.json({ error: "Producto inválido." }, { status: 400 });
      if (action === "disable") {
        const preference = await upsertReplenishmentPreference(household.id, user.id, { canonical_name: canonicalName, enabled: false });
        return NextResponse.json({ preference });
      }
      if (action === "snooze") {
        const snoozedUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const preference = await upsertReplenishmentPreference(household.id, user.id, { canonical_name: canonicalName, enabled: true, snoozed_until: snoozedUntil });
        return NextResponse.json({ preference });
      }
      if (action === "interval") {
        const intervalDays = Number(body.intervalDays);
        if (!Number.isInteger(intervalDays) || intervalDays < 2 || intervalDays > 365) return NextResponse.json({ error: "La frecuencia debe estar entre 2 y 365 días." }, { status: 400 });
        const preference = await upsertReplenishmentPreference(household.id, user.id, { canonical_name: canonicalName, enabled: true, preferred_interval_days: intervalDays, snoozed_until: null });
        return NextResponse.json({ preference });
      }
      return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
    }

    const listId = typeof body.listId === "string" ? body.listId : "";
    if (!listId || await getListHouseholdId(listId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });
    const [purchases, activeItems, preferences] = await Promise.all([
      listPurchaseHistory(household.id),
      getItems(listId, true),
      getReplenishmentPreferences(household.id),
    ]);
    const suggestions = buildReplenishmentSuggestions(purchases, activeItems, preferences);
    return NextResponse.json({
      suggestions,
      analyzed_purchases: purchases.length,
      generated_at: new Date().toISOString(),
      message: purchases.length < 4 ? "Seguiré aprendiendo conforme marques más compras." : suggestions.length ? undefined : "No encontré productos con suficiente evidencia para reponer hoy.",
    } satisfies ReplenishmentResponse);
  } catch (error) {
    console.warn("replenishment.request failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "No pude preparar sugerencias. Tu lista no cambió." }, { status: 500 });
  }
}
