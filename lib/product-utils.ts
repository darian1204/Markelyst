import type { HouseholdProduct, ItemCategory, ItemDraft } from "./types";

const categoryKeywords: Record<Exclude<ItemCategory, "otros">, string[]> = {
  frutas_y_verduras: ["aguacate", "apio", "brócoli", "cebolla", "cilantro", "espinaca", "fresa", "fruta", "jitomate", "lechuga", "limón", "manzana", "naranja", "papa", "pepino", "plátano", "tomate", "verdura", "zanahoria"],
  lacteos: ["leche", "queso", "yogur", "yogurt", "crema", "mantequilla", "huevo"],
  carnes: ["carne", "pollo", "pescado", "jamón", "salchicha", "tocino", "res", "cerdo"],
  despensa: ["arroz", "frijol", "pasta", "sopa", "cereal", "harina", "azúcar", "sal", "aceite", "atún", "galleta", "pan", "tortilla", "avena", "café", "chips", "papitas", "botana"],
  bebidas: ["agua", "jugo", "refresco", "soda", "coca", "bebida", "cerveza", "vino", "té"],
  limpieza: ["jabón", "jabon", "traste", "detergente", "cloro", "suavizante", "esponja", "limpiador", "bolsa", "basura", "papel", "servilleta"],
  higiene: ["shampoo", "champú", "pasta dental", "cepillo", "desodorante", "toalla", "pañal", "higiene", "rastrillo"],
};

export function normalizeProductName(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

type GlobalProductCatalogEntry = {
  canonical_name: string;
  aliases: string[];
  unit: string;
  category: ItemCategory;
};

const globalProductCatalog: GlobalProductCatalogEntry[] = [
  { canonical_name: "Leche", aliases: ["leche", "leche entera", "leche deslactosada"], unit: "litro", category: "lacteos" },
  { canonical_name: "Queso", aliases: ["queso", "queso panela", "queso manchego"], unit: "pieza", category: "lacteos" },
  { canonical_name: "Crema", aliases: ["crema", "crema ácida"], unit: "pieza", category: "lacteos" },
  { canonical_name: "Yogurt", aliases: ["yogurt", "yogur"], unit: "pieza", category: "lacteos" },
  { canonical_name: "Huevo", aliases: ["huevo", "huevos"], unit: "caja", category: "lacteos" },
  { canonical_name: "Pollo", aliases: ["pollo", "pechuga de pollo", "pierna de pollo"], unit: "kg", category: "carnes" },
  { canonical_name: "Carne molida", aliases: ["carne molida", "molida", "carne de res molida"], unit: "kg", category: "carnes" },
  { canonical_name: "Bistec", aliases: ["bistec", "bisteces", "bistec de res"], unit: "kg", category: "carnes" },
  { canonical_name: "Jamón", aliases: ["jamón", "jamon"], unit: "kg", category: "carnes" },
  { canonical_name: "Tortillas", aliases: ["tortilla", "tortillas", "tortillas de maíz"], unit: "paquete", category: "despensa" },
  { canonical_name: "Pan", aliases: ["pan", "pan de caja", "bolillo"], unit: "paquete", category: "despensa" },
  { canonical_name: "Arroz", aliases: ["arroz", "arroz blanco"], unit: "bolsa", category: "despensa" },
  { canonical_name: "Frijol", aliases: ["frijol", "frijoles"], unit: "bolsa", category: "despensa" },
  { canonical_name: "Pasta", aliases: ["pasta", "espagueti", "sopa de pasta"], unit: "paquete", category: "despensa" },
  { canonical_name: "Cereal", aliases: ["cereal", "cereales"], unit: "caja", category: "despensa" },
  { canonical_name: "Café", aliases: ["café", "cafe", "café soluble"], unit: "pieza", category: "despensa" },
  { canonical_name: "Azúcar", aliases: ["azúcar", "azucar"], unit: "bolsa", category: "despensa" },
  { canonical_name: "Sal", aliases: ["sal", "sal de mesa"], unit: "pieza", category: "despensa" },
  { canonical_name: "Aceite", aliases: ["aceite", "aceite de cocina"], unit: "litro", category: "despensa" },
  { canonical_name: "Atún", aliases: ["atún", "atun", "lata de atún"], unit: "caja", category: "despensa" },
  { canonical_name: "Galletas", aliases: ["galleta", "galletas"], unit: "paquete", category: "despensa" },
  { canonical_name: "Coca-Cola", aliases: ["coca", "coca cola", "coca-cola", "refresco de cola"], unit: "litro", category: "bebidas" },
  { canonical_name: "Agua", aliases: ["agua", "agua purificada", "garrafón", "garrafon"], unit: "litro", category: "bebidas" },
  { canonical_name: "Jugo", aliases: ["jugo", "jugo de naranja"], unit: "litro", category: "bebidas" },
  { canonical_name: "Jitomate", aliases: ["jitomate", "tomate", "tomates"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Cebolla", aliases: ["cebolla", "cebollas"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Papa", aliases: ["papa", "papas"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Plátano", aliases: ["plátano", "platano", "plátanos", "banano"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Manzana", aliases: ["manzana", "manzanas"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Limón", aliases: ["limón", "limon", "limones"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Aguacate", aliases: ["aguacate", "aguacates"], unit: "kg", category: "frutas_y_verduras" },
  { canonical_name: "Lechuga", aliases: ["lechuga", "lechugas"], unit: "pieza", category: "frutas_y_verduras" },
  { canonical_name: "Cilantro", aliases: ["cilantro"], unit: "pieza", category: "frutas_y_verduras" },
  { canonical_name: "Jabón para trastes", aliases: ["jabón de trastes", "jabon de trastes", "jabón para trastes", "jabon para platos"], unit: "botella", category: "limpieza" },
  { canonical_name: "Detergente", aliases: ["detergente", "detergente para ropa"], unit: "botella", category: "limpieza" },
  { canonical_name: "Cloro", aliases: ["cloro", "blanqueador"], unit: "botella", category: "limpieza" },
  { canonical_name: "Suavizante", aliases: ["suavizante", "suavizante de ropa"], unit: "botella", category: "limpieza" },
  { canonical_name: "Papel de baño", aliases: ["papel baño", "papel de baño", "papel sanitario"], unit: "paquete", category: "higiene" },
  { canonical_name: "Servilletas", aliases: ["servilleta", "servilletas"], unit: "paquete", category: "limpieza" },
  { canonical_name: "Shampoo", aliases: ["shampoo", "champú", "champu"], unit: "botella", category: "higiene" },
  { canonical_name: "Pasta dental", aliases: ["pasta dental", "pasta de dientes"], unit: "pieza", category: "higiene" },
  { canonical_name: "Desodorante", aliases: ["desodorante"], unit: "pieza", category: "higiene" },
  { canonical_name: "Bolsas para basura", aliases: ["bolsas de basura", "bolsas para basura", "bolsas negras"], unit: "paquete", category: "limpieza" },
];

export function searchGlobalProductCatalog(query: string): HouseholdProduct[] {
  const normalizedQuery = normalizeProductName(query);
  if (normalizedQuery.length < 2) return [];
  return globalProductCatalog
    .flatMap((entry): HouseholdProduct[] => {
      const candidates = [entry.canonical_name, ...entry.aliases];
      const matched = candidates
        .map((candidate) => ({ candidate, normalized: normalizeProductName(candidate) }))
        .filter(({ normalized }) => normalized === normalizedQuery || normalized.startsWith(normalizedQuery) || normalizedQuery.startsWith(normalized) || normalized.includes(normalizedQuery))
        .sort((a, b) => (a.normalized === normalizedQuery ? -1 : b.normalized === normalizedQuery ? 1 : a.normalized.length - b.normalized.length))[0];
      if (!matched) return [];
      return [{
        id: `global-${normalizeProductName(entry.canonical_name).replace(/\s+/g, "-")}`,
        canonical_name: entry.canonical_name,
        normalized_name: normalizeProductName(entry.canonical_name),
        default_quantity: "1",
        default_unit: entry.unit,
        default_category: entry.category,
        default_note: "",
        usage_count: 0,
        last_used_at: null,
        matched_alias: matched.candidate,
      } satisfies HouseholdProduct];
    })
    .sort((a, b) => Number(b.matched_alias === normalizedQuery) - Number(a.matched_alias === normalizedQuery))
    .slice(0, 5);
}

export function inferCategory(name: string): ItemCategory {
  const normalized = normalizeProductName(name);
  for (const [category, keywords] of Object.entries(categoryKeywords) as [Exclude<ItemCategory, "otros">, string[]][]) {
    if (keywords.some((keyword) => normalized.includes(normalizeProductName(keyword)))) return category;
  }
  return "otros";
}

const unitKeywords: Array<{ unit: string; keywords: string[] }> = [
  { unit: "litro", keywords: ["leche", "agua", "jugo", "aceite", "vinagre", "refresco", "soda", "coca", "bebida"] },
  { unit: "kg", keywords: ["carne", "pollo", "pescado", "res", "cerdo", "bistec", "chuleta", "carne molida", "jamon"] },
  { unit: "paquete", keywords: ["papel", "servilleta", "pan", "tortilla", "galleta", "chips", "pasta", "pañal", "bolsa", "basura"] },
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

const quantityWords: Record<string, string> = { un: "1", una: "1", uno: "1", unos: "1", unas: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6", siete: "7", ocho: "8", nueve: "9", diez: "10" };
const quantityPattern = "(?:\\d+(?:[.,]\\d+)?|un(?:a|o|os|as)?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)";
const quantityPrefixPattern = `(?:${quantityPattern}\\s*(?:kg|kilos?|litros?|l|piezas?|paquetes?|cajas?|bolsas?|botellas?)?\\s+de\\s+|${quantityPattern}\\s+)`;

export function extractExplicitProductDetails(name: string) {
  const explicit = name.trim().match(new RegExp(`^(${quantityPattern})\\s*(kg|kilos?|litros?|l|piezas?|paquetes?|cajas?|bolsas?|botellas?)?\\s+(?:de\\s+)?`, "i"));
  if (!explicit) return null;
  const quantity = quantityWords[explicit[1].toLocaleLowerCase()] ?? explicit[1].replace(",", ".");
  return { quantity, unit: explicit[2] ? unitFromText(explicit[2]) : undefined };
}

export function inferProductDetails(name: string) {
  const explicit = extractExplicitProductDetails(name);
  return { quantity: explicit?.quantity ?? "1", unit: explicit?.unit ?? inferUnit(name), category: inferCategory(name), note: "" };
}

export function splitProductText(text: string) {
  return text
    .replace(/\s+(?:y|e)\s+/gi, ",")
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function cleanCapturedProductName(value: string) {
  const cleaned = value
    .trim()
    .replace(/^(?:(?:me\s+)?(?:hace|hacen)\s+falta|me\s+falta|hay\s+que\s+comprar|tengo\s+que\s+comprar|quiero|comprar|compra|agrega(?:r)?|añade|anota|necesito|falta|trae|traer|pon|mete)\s+/i, "")
    .replace(new RegExp(`^${quantityPrefixPattern}`, "i"), "")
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
