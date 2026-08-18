import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalHistorySummary, validateAiItems, validateHistorySummary } from "../lib/server/ai-schemas.ts";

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
