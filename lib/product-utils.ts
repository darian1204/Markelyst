import type { ItemCategory, ItemDraft } from "./types";

const categoryKeywords: Record<Exclude<ItemCategory, "otros">, string[]> = {
  frutas_y_verduras: ["aguacate", "apio", "brócoli", "cebolla", "cilantro", "espinaca", "fresa", "fruta", "jitomate", "lechuga", "limón", "manzana", "naranja", "papa", "pepino", "plátano", "tomate", "verdura", "zanahoria"],
  lacteos: ["leche", "queso", "yogur", "yogurt", "crema", "mantequilla", "huevo"],
  carnes: ["carne", "pollo", "pescado", "jamón", "salchicha", "tocino", "res", "cerdo"],
  despensa: ["arroz", "frijol", "pasta", "sopa", "cereal", "harina", "azúcar", "sal", "aceite", "atún", "galleta", "pan", "tortilla", "avena", "café", "chips", "papitas", "botana"],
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

function unitFromText(value: string) {
  const explicitUnit = value.toLocaleLowerCase();
  return explicitUnit.startsWith("kg") || explicitUnit.startsWith("kilo") ? "kg"
    : explicitUnit.startsWith("l") ? "litro"
      : explicitUnit.startsWith("pieza") ? "pieza"
        : explicitUnit.startsWith("paquete") ? "paquete"
          : explicitUnit.startsWith("caja") ? "caja"
            : explicitUnit.startsWith("bolsa") ? "bolsa"
              : "botella";
}

export function extractExplicitProductDetails(name: string) {
  const explicit = name.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|kilos?|litros?|l|piezas?|paquetes?|cajas?|bolsas?|botellas?)?\s+(?:de\s+)?/i);
  return explicit ? { quantity: explicit[1].replace(",", "."), unit: explicit[2] ? unitFromText(explicit[2]) : undefined } : null;
}

export function inferProductDetails(name: string) {
  const explicit = extractExplicitProductDetails(name);
  return { quantity: explicit?.quantity ?? "1", unit: explicit?.unit ?? inferUnit(name), category: inferCategory(name), note: "" };
}

export function splitProductText(text: string) {
  return text
    .replace(/\s+y\s+/gi, ",")
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function cleanCapturedProductName(value: string) {
  const cleaned = value
    .trim()
    .replace(/^(?:comprar|compra|agrega(?:r)?|añade|anota|necesito)\s+/i, "")
    .replace(/^(?:\d+(?:[.,]\d+)?\s*(?:kg|kilos?|litros?|l|piezas?|paquetes?|cajas?|bolsas?|botellas?)?\s*(?:de\s+)?|(?:unas?|unos?)\s+(?:de\s+)?)/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  return cleaned ? cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1) : cleaned;
}

function escapeRegExp(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export function extractVariantNote(input: string, canonicalName: string, matchedAlias = "") {
  let residual = cleanCapturedProductName(input);
  const candidates = [canonicalName, matchedAlias].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const candidate of candidates) residual = residual.replace(new RegExp(`\\b${escapeRegExp(candidate).replace(/\\s+/g, "\\\\s+")}\\b`, "i"), " ");
  return residual.replace(/\b(?:de|del|la|el|y)\b/gi, " ").replace(/\s+/g, " ").trim();
}

export function combineProductNotes(...notes: string[]) {
  return [...new Set(notes.flatMap((note) => note.split(/[\/,]+/).map((part) => part.trim()).filter(Boolean)))].join(" / ");
}

export function parseLocalProducts(text: string): ItemDraft[] {
  return splitProductText(text).slice(0, 20).map((entry) => ({
    name: cleanCapturedProductName(entry),
    ...inferProductDetails(entry),
  }));
}

export function estimateProductConfidence(name: string) {
  const normalized = normalizeProductName(name);
  if (!normalized || inferCategory(name) === "otros") return 0.55;
  if (/\b(coca|chips|papitas|moradas?|fuego|grandes?|integrales|sin azucar)\b/.test(normalized)) return 0.78;
  if (/\b(jabon|trastes|jitomate|tomte|tortila|huebo)\b/.test(normalized)) return 0.72;
  return 0.9;
}

export function shouldUseAiForProductText(text: string) {
  const entries = splitProductText(text);
  return entries.length > 1 || entries.some((entry) => estimateProductConfidence(entry) < 0.8);
}

export const supermarketCategoryOrder: ItemCategory[] = ["frutas_y_verduras", "carnes", "lacteos", "despensa", "bebidas", "limpieza", "higiene", "otros"];
