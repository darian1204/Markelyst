import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalHistoryCleanup, buildLocalHistorySummary, validateAiItems, validateHistoryCleanup, validateHistorySummary } from "../lib/server/ai-schemas.ts";

test("rechaza respuestas estructuradas inválidas y limita campos", () => {
  assert.equal(validateAiItems({ items: [{ name: "Leche", quantity: "1", unit: "litro", category: "inventada", note: "", confidence: 1 }] }), null);
  assert.deepEqual(validateAiItems({ items: [{ name: " Leche ", quantity: "", unit: "", category: "lacteos", note: "", confidence: 2 }]}), [{ name: "Leche", quantity: "1", unit: "pieza", category: "lacteos", note: "", confidence: 1 }]);
});

test("valida resumen corto y usa fallback local sin inventar compras", () => {
  assert.equal(validateHistorySummary({ summary: "  Resumen breve. " }), "Resumen breve.");
  assert.equal(validateHistorySummary({ summary: "x".repeat(601) }), null);
  assert.match(buildLocalHistorySummary({ period: "30_days", totalPurchases: 3, byCategory: { lacteos: 2, despensa: 1 }, frequentProducts: [{ name: "Leche", count: 2 }] }), /3 compras/);
  assert.equal(buildLocalHistorySummary({ period: "30_days", totalPurchases: 0, byCategory: {}, frequentProducts: [] }), "Todavía no hay suficientes datos para generar un resumen.");
});

test("la limpieza solo acepta ids existentes, cambios reales y confianza alta", () => {
  const item = { id: "item-1", shopping_list_id: "list-1", name: "leche", quantity: "1", unit: "litro", category: "otros" as const, note: "", status: "purchased" as const, is_purchased: true, added_by: "u", purchased_by: "u", created_at: "2026-08-01T00:00:00Z", updated_at: "2026-08-01T00:00:00Z", purchased_at: "2026-08-01T00:00:00Z", list_title: "Lista" };
  assert.deepEqual(validateHistoryCleanup({ suggestions: [{ item_id: "missing", proposed: { name: "Leche", quantity: "1", unit: "litro", category: "lacteos", note: "" }, reason: "Corrección", confidence: 0.9 }] }, [item]), []);
  const valid = validateHistoryCleanup({ suggestions: [{ item_id: "item-1", proposed: { name: "Leche", quantity: "1", unit: "litro", category: "lacteos", note: "" }, reason: "Nombre y categoría", confidence: 0.9 }] }, [item]);
  assert.equal(valid?.[0]?.proposed.category, "lacteos");
  assert.equal(buildLocalHistoryCleanup([item])[0]?.proposed.category, "lacteos");
});
