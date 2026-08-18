import test from "node:test";
import assert from "node:assert/strict";
import { cleanCapturedProductName, extractExplicitProductDetails, extractVariantNote, parseLocalProducts, shouldUseAiForProductText, splitProductText } from "../lib/product-utils.ts";

test("separa productos por comas, y y punto y coma", () => {
  assert.deepEqual(splitProductText("leche, tortillas y jabón; agua"), ["leche", "tortillas", "jabón", "agua"]);
});

test("fallback local conserva cantidad, unidad y normaliza el nombre", () => {
  const [tomato, milk] = parseLocalProducts("2 kilos de tomate, una leche lala");
  assert.deepEqual(tomato, { name: "Tomate", quantity: "2", unit: "kg", category: "frutas_y_verduras", note: "" });
  assert.equal(milk.name, "Leche lala");
  assert.equal(milk.quantity, "1");
  assert.equal(milk.unit, "litro");
});

test("solo marca para IA los textos múltiples o de baja confianza", () => {
  assert.equal(shouldUseAiForProductText("leche"), false);
  assert.equal(shouldUseAiForProductText("leche y tortillas"), true);
  assert.equal(shouldUseAiForProductText("producto desconocido"), true);
  assert.equal(shouldUseAiForProductText("3 litros de coca"), true);
  assert.equal(shouldUseAiForProductText("8kg de carne"), false);
});

test("entiende frases humanas con cantidad, prefijo y variante", () => {
  assert.equal(cleanCapturedProductName("comprar coca"), "Coca");
  assert.deepEqual(extractExplicitProductDetails("3 litros de coca"), { quantity: "3", unit: "litro" });
  assert.equal(extractVariantNote("chips moradas", "Papitas Chips", "chips"), "moradas");
});
