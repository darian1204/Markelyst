import test from "node:test";
import assert from "node:assert/strict";
import { buildShoppingMessage, whatsappUrl } from "../lib/share-list.ts";
import type { ItemCategory, ShoppingItem } from "../lib/types.ts";

const labels = { frutas_y_verduras: "Frutas y verduras", lacteos: "Lácteos", limpieza: "Limpieza" } as Record<ItemCategory, string>;
const base = { shopping_list_id: "list-1", quantity: null, unit: "pieza", note: null, status: "pending", added_by: "user-1", purchased_by: null, created_at: "2026-10-23T12:00:00.000Z", updated_at: "2026-10-23T12:00:00.000Z", purchased_at: null } as const;
const items = [
  { ...base, id: "1", name: "Leche", quantity: "2", unit: "litro", category: "lacteos", note: "deslactosada" },
  { ...base, id: "2", name: "Jitomate", quantity: "1", unit: "kg", category: "frutas_y_verduras" },
  { ...base, id: "3", name: "Cloro", category: "limpieza" },
] as ShoppingItem[];

test("agrupa los pendientes por categoría en el orden del súper", () => {
  const text = buildShoppingMessage("Mandado", items, ["frutas_y_verduras", "lacteos"] as ItemCategory[], labels);
  assert.match(text, /^\*Voy al súper\* · Mandado\n3 cosas en la lista:/);
  assert.ok(text.indexOf("*Frutas y verduras*") < text.indexOf("*Lácteos*"));
  assert.ok(text.indexOf("*Lácteos*") < text.indexOf("*Limpieza*"), "las categorías fuera del orden van al final");
  assert.match(text, /- Leche · 2 litro \(deslactosada\)/);
  assert.match(text, /- Cloro · pieza/);
});

test("el link de WhatsApp lleva el texto codificado", () => {
  assert.equal(whatsappUrl("Leche & pan\n2"), "https://wa.me/?text=Leche%20%26%20pan%0A2");
});
