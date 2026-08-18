import test from "node:test";
import assert from "node:assert/strict";
import { historyToCsv, itemsToCsv, listToText } from "../lib/export-utils.ts";
import type { PurchaseHistoryItem, ShoppingItem, ShoppingList } from "../lib/types.ts";

const baseItem = { id: "item-1", shopping_list_id: "list-1", name: "Leche, entera", quantity: "2", unit: "litro", category: "lacteos", note: "Marca \"A\"", status: "pending", is_purchased: false, added_by: "user-1", purchased_by: null, created_at: "2026-08-17T12:00:00.000Z", updated_at: "2026-08-17T12:00:00.000Z", purchased_at: null } satisfies ShoppingItem;
const list = { id: "list-1", household_id: "home-1", title: "Mandado de prueba", status: "active", note: null, created_by: "user-1", completed_by: null, created_at: "2026-08-17T12:00:00.000Z", updated_at: "2026-08-17T12:00:00.000Z", completed_at: null } satisfies ShoppingList;

test("exporta una lista legible en texto", () => {
  assert.match(listToText(list, [baseItem]), /Mandado de prueba/);
  assert.match(listToText(list, [baseItem]), /Leche, entera · 2 litro/);
});

test("escapa comas, saltos y comillas en CSV", () => {
  const csv = itemsToCsv([baseItem]);
  assert.match(csv, /"Leche, entera"/);
  assert.match(csv, /"Marca ""A"""/);
});

test("exporta el historial con el título de la lista", () => {
  const history = { ...baseItem, status: "purchased", is_purchased: true, purchased_at: "2026-08-17T12:00:00.000Z", list_title: "Mandado semanal" } satisfies PurchaseHistoryItem;
  assert.match(historyToCsv([history]), /Mandado semanal/);
});
