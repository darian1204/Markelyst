import test from "node:test";
import assert from "node:assert/strict";
import { buildPreviousPurchaseDrafts, buildReplenishmentSuggestions, classifyRoutineReplenishmentRequest, isRoutineReplenishmentRequest } from "../lib/replenishment.ts";

const purchase = (name: string, purchasedAt: string, quantity = "1") => ({
  name,
  quantity,
  unit: "pieza",
  category: "despensa" as const,
  note: "",
  purchased_at: purchasedAt,
});

test("sugiere solo cuando existe cadencia repetida y explica la evidencia", () => {
  const suggestions = buildReplenishmentSuggestions([
    purchase("Tortillas", "2026-08-01T12:00:00Z"),
    purchase("Tortillas", "2026-08-08T12:00:00Z"),
    purchase("Tortillas", "2026-08-15T12:00:00Z"),
    purchase("Café", "2026-08-10T12:00:00Z"),
  ], [], [], new Date("2026-08-22T12:00:00Z"));
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0]?.name, "Tortillas");
  assert.equal(suggestions[0]?.typical_interval_days, 7);
  assert.match(suggestions[0]?.reason ?? "", /3 veces/);
});

test("no repite pendientes y respeta desactivar, posponer y frecuencia corregida", () => {
  const history = [purchase("Leche", "2026-08-01T12:00:00Z"), purchase("Leche", "2026-08-08T12:00:00Z")];
  const now = new Date("2026-08-20T12:00:00Z");
  assert.equal(buildReplenishmentSuggestions(history, [{ name: "leche", status: "pending" }], [], now).length, 0);
  assert.equal(buildReplenishmentSuggestions(history, [], [{ normalized_name: "leche", enabled: false, preferred_interval_days: null, snoozed_until: null }], now).length, 0);
  assert.equal(buildReplenishmentSuggestions(history, [], [{ normalized_name: "leche", enabled: true, preferred_interval_days: null, snoozed_until: "2026-08-21T00:00:00Z" }], now).length, 0);
  const adjusted = buildReplenishmentSuggestions(history, [], [{ normalized_name: "leche", enabled: true, preferred_interval_days: 30, snoozed_until: null }], now);
  assert.equal(adjusted.length, 0);
});

test("varias unidades compradas el mismo día cuentan como una sola ocasión", () => {
  const suggestions = buildReplenishmentSuggestions([
    purchase("Agua", "2026-08-01T10:00:00Z"),
    purchase("Agua", "2026-08-01T11:00:00Z"),
    purchase("Agua", "2026-08-08T10:00:00Z"),
  ], [], [], new Date("2026-08-15T12:00:00Z"));
  assert.equal(suggestions[0]?.purchase_count, 2);
});

test("evita frecuencias agresivas y presenta el nombre de forma legible", () => {
  const suggestions = buildReplenishmentSuggestions([
    purchase("jamon", "2026-08-01T10:00:00Z"),
    purchase("jamon", "2026-08-02T10:00:00Z"),
    purchase("jamon", "2026-08-03T10:00:00Z"),
  ], [], [], new Date("2026-08-06T12:00:00Z"));
  assert.equal(suggestions[0]?.name, "Jamon");
  assert.equal(suggestions[0]?.typical_interval_days, 3);
});

test("entiende peticiones genéricas del historial incluso con errores comunes", () => {
  [
    "lo de siempre",
    "lo de la vez pasada",
    "lo de la ves pasada",
    "Pon lo de la última vez, por favor",
    "repite la lista anterior",
    "el mandado pasado",
  ].forEach((phrase) => assert.equal(isRoutineReplenishmentRequest(phrase), true, phrase));
  assert.equal(classifyRoutineReplenishmentRequest("lo de siempre"), "recurring");
  assert.equal(classifyRoutineReplenishmentRequest("lo de la ves pasada"), "previous");
  ["leche de la semana pasada", "pan de siempre", "comprar jamón"].forEach((phrase) => assert.equal(isRoutineReplenishmentRequest(phrase), false, phrase));
});

test("la vez pasada recupera solo la ocasión más reciente y omite lo que ya está pendiente", () => {
  const drafts = buildPreviousPurchaseDrafts([
    purchase("Jugo", "2026-08-19T19:06:00Z"),
    purchase("Tomates", "2026-08-19T18:42:00Z", "4"),
    purchase("Leche", "2026-08-18T21:00:00Z"),
  ], [{ name: "jugo", status: "pending" }]);
  assert.deepEqual(drafts.map((draft) => draft.name), ["Tomates"]);
  assert.equal(drafts[0]?.quantity, "4");
});
