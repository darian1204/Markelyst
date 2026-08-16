import type { ItemCategory } from "./types";

const categoryKeywords: Record<Exclude<ItemCategory, "otros">, string[]> = {
  frutas_y_verduras: ["aguacate", "apio", "brócoli", "cebolla", "cilantro", "espinaca", "fresa", "fruta", "jitomate", "lechuga", "limón", "manzana", "naranja", "papa", "pepino", "plátano", "tomate", "verdura", "zanahoria"],
  lacteos: ["leche", "queso", "yogur", "yogurt", "crema", "mantequilla", "huevo"],
  carnes: ["carne", "pollo", "pescado", "jamón", "salchicha", "tocino", "res", "cerdo"],
  despensa: ["arroz", "frijol", "pasta", "sopa", "cereal", "harina", "azúcar", "sal", "aceite", "atún", "galleta", "pan", "tortilla", "avena", "café"],
  bebidas: ["agua", "jugo", "refresco", "coca", "bebida", "cerveza", "vino", "té"],
  limpieza: ["jabón", "detergente", "cloro", "suavizante", "esponja", "limpiador", "bolsa", "papel", "servilleta"],
  higiene: ["shampoo", "champú", "pasta dental", "cepillo", "desodorante", "toalla", "pañal", "higiene", "rastrillo"],
};

export function normalizeProductName(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function inferCategory(name: string): ItemCategory {
  const normalized = normalizeProductName(name);
  for (const [category, keywords] of Object.entries(categoryKeywords) as [Exclude<ItemCategory, "otros">, string[]][]) {
    if (keywords.some((keyword) => normalized.includes(normalizeProductName(keyword)))) return category;
  }
  return "otros";
}

const unitKeywords: Array<{ unit: string; keywords: string[] }> = [
  { unit: "litro", keywords: ["leche", "agua", "jugo", "aceite", "vinagre", "refresco", "coca", "bebida"] },
  { unit: "kg", keywords: ["carne", "pollo", "pescado", "res", "cerdo", "bistec", "chuleta", "carne molida", "jamon"] },
  { unit: "paquete", keywords: ["papel", "servilleta", "pan", "tortilla", "galleta", "chips", "pasta", "pañal"] },
  { unit: "caja", keywords: ["huevo", "huevos", "cereal", "te", "té", "atun", "atún"] },
  { unit: "bolsa", keywords: ["arroz", "frijol", "papa", "papas", "azucar", "azúcar", "harina"] },
  { unit: "botella", keywords: ["shampoo", "champu", "champú", "detergente", "cloro", "suavizante", "vino", "cerveza"] },
];

function inferUnit(name: string) {
  const normalized = normalizeProductName(name);
  return unitKeywords.find(({ keywords }) => keywords.some((keyword) => normalized.includes(normalizeProductName(keyword))))?.unit ?? "pieza";
}

export function inferProductDetails(name: string) {
  const explicit = name.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|kilos?|l|litros?|piezas?|paquetes?|cajas?|bolsas?|botellas?)?\s+(?:de\s+)?/i);
  const explicitUnit = explicit?.[2]?.toLocaleLowerCase();
  const unit = explicitUnit
    ? explicitUnit.startsWith("kg") || explicitUnit.startsWith("kilo") ? "kg"
      : explicitUnit.startsWith("l") ? "litro"
        : explicitUnit.startsWith("pieza") ? "pieza"
          : explicitUnit.startsWith("paquete") ? "paquete"
            : explicitUnit.startsWith("caja") ? "caja"
              : explicitUnit.startsWith("bolsa") ? "bolsa"
                : "botella"
    : inferUnit(name);
  return { quantity: explicit?.[1]?.replace(",", ".") ?? "1", unit, category: inferCategory(name), note: "" };
}

export const supermarketCategoryOrder: ItemCategory[] = ["frutas_y_verduras", "carnes", "lacteos", "despensa", "bebidas", "limpieza", "higiene", "otros"];
