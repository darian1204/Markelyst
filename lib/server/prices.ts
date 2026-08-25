import "server-only";

import type { HouseholdProductPreference, PriceRetailer } from "@/lib/types";
import { normalizeProductName } from "@/lib/product-utils";

export type PriceSearchItem = {
  name: string;
  quantity: string | null;
  unit: string;
};

export type PriceOffer = {
  retailer: PriceRetailer;
  source_url: string;
  title: string;
  brand: string | null;
  package_quantity: number | null;
  package_unit: string | null;
  price: number;
  promo_price: number | null;
  availability: "available" | "unavailable" | "unknown";
  confidence: number;
};

type RetailerDefinition = {
  id: PriceRetailer;
  name: string;
  domain: string;
};

export const retailers: RetailerDefinition[] = [
  { id: "walmart", name: "Walmart", domain: "walmart.com.mx" },
  { id: "alsuper", name: "Alsuper", domain: "alsuper.com" },
];

// El presupuesto ejecuta varias búsquedas; un proveedor lento no debe bloquear toda la lista.
const SEARCH_TIMEOUT_MS = 9_000;

export function isPriceSearchEnabled() {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

export function retailerName(retailer: PriceRetailer) {
  return retailers.find((entry) => entry.id === retailer)?.name ?? retailer;
}

function normalizeMoney(raw: string) {
  const compact = raw.replace(/\s/g, "");
  if (compact.includes(",") && compact.includes(".")) return Number(compact.replace(/,/g, ""));
  if (compact.includes(",")) {
    const parts = compact.split(",");
    return Number(parts.at(-1)?.length === 2 ? compact.replace(",", ".") : compact.replace(/,/g, ""));
  }
  return Number(compact);
}

function findPrice(text: string) {
  const matches = [...text.matchAll(/(?:MX\$|MXN|\$)\s*([0-9][0-9,.]*)(?!\s*%)/gi)]
    .map((match) => normalizeMoney(match[1] ?? ""))
    .filter((price) => Number.isFinite(price) && price > 0 && price < 100_000);
  return matches[0] ?? null;
}

function normalizePackageUnit(unit: string) {
  const normalized = unit.toLocaleLowerCase().replace(/[.]$/, "");
  if (["g", "gr", "gramo", "gramos"].includes(normalized)) return "kg";
  if (["ml", "mililitro", "mililitros"].includes(normalized)) return "litro";
  if (["l", "lt", "litro", "litros"].includes(normalized)) return "litro";
  if (["kg", "kilo", "kilos"].includes(normalized)) return "kg";
  if (["pza", "pieza", "piezas", "unidad", "unidades"].includes(normalized)) return "pieza";
  if (["paq", "paquete", "paquetes", "pack"].includes(normalized)) return "paquete";
  return normalized;
}

function parsePackage(title: string) {
  const match = title.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(kg|kilo?s?|g|gr(?:amos?)?|l|lt|litro?s?|ml|mililitro?s?|pza?s?|pieza?s?|unidad(?:es)?|paq(?:uete?s?)?|pack)(?=\s|$)/i);
  if (!match) return { quantity: null, unit: null };
  const rawQuantity = Number((match[1] ?? "").replace(",", "."));
  const rawUnit = (match[2] ?? "").toLocaleLowerCase();
  const unit = normalizePackageUnit(rawUnit);
  const quantity = ["g", "gr", "gramo", "gramos"].includes(rawUnit) ? rawQuantity / 1000
    : ["ml", "mililitro", "mililitros"].includes(rawUnit) ? rawQuantity / 1000
      : rawQuantity;
  return { quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null, unit };
}

function requestedUnit(unit: string) {
  return normalizePackageUnit(unit || "pieza");
}

function tokenize(value: string) {
  return new Set(normalizeProductName(value).split(/\s+/).filter((token) => token.length > 1));
}

function scoreTitle(title: string, item: PriceSearchItem, preference?: HouseholdProductPreference) {
  const requested = tokenize(item.name);
  const actual = tokenize(title);
  const overlap = [...requested].filter((token) => actual.has(token)).length;
  if (!overlap) return 0;
  const overlapScore = overlap / Math.max(requested.size, 1);
  const preferredBrand = preference?.preferred_brand ? normalizeProductName(preference.preferred_brand) : "";
  const brandScore = preferredBrand && normalizeProductName(title).includes(preferredBrand) ? 0.18 : 0;
  const packageScore = preference?.preferred_package_quantity && title.includes(String(preference.preferred_package_quantity)) ? 0.08 : 0;
  return Math.min(0.98, 0.35 + overlapScore * 0.45 + brandScore + packageScore);
}

function isExcluded(title: string, preference?: HouseholdProductPreference) {
  const normalizedTitle = normalizeProductName(title);
  return preference?.excluded_brands.some((brand) => brand && normalizedTitle.includes(normalizeProductName(brand))) ?? false;
}

async function firecrawlSearch(query: string, retailer: RetailerDefinition) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const response = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        limit: 5,
        includeDomains: [retailer.domain],
        country: "MX",
        location: "Chihuahua, Mexico",
        scrapeOptions: {
          formats: [{ type: "markdown" }],
          onlyMainContent: true,
          maxAge: 12 * 60 * 60 * 1000,
        },
      }),
    });
    if (!response.ok) throw new Error(`Firecrawl ${response.status}`);
    const payload = await response.json() as { data?: { web?: Array<{ url?: string; title?: string; description?: string; markdown?: string }> } };
    return payload.data?.web ?? [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchRetailerPrices(item: PriceSearchItem, retailer: RetailerDefinition, preference?: HouseholdProductPreference): Promise<PriceOffer[]> {
  const preferredBrand = preference?.preferred_brand?.trim();
  const query = [item.name, item.quantity, item.unit, preferredBrand].filter(Boolean).join(" ");
  const results = await firecrawlSearch(query, retailer);
  return results.flatMap((result) => {
    const title = (result.title ?? "").trim();
    const text = `${title}\n${result.markdown ?? result.description ?? ""}`;
    const price = findPrice(text);
    if (!result.url || !title || !price || isExcluded(title, preference)) return [];
    const pack = parsePackage(title);
    const confidence = scoreTitle(title, item, preference);
    if (confidence < 0.45) return [];
    return [{
      retailer: retailer.id,
      source_url: result.url,
      title,
      brand: preferredBrand && normalizeProductName(title).includes(normalizeProductName(preferredBrand)) ? preferredBrand : null,
      package_quantity: pack.quantity,
      package_unit: pack.unit,
      price,
      promo_price: null,
      availability: "available" as const,
      confidence,
    }];
  }).sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

export function unitQuantity(quantity: string | null, unit: string) {
  const parsed = Number((quantity ?? "1").replace(",", ".").match(/[0-9]+(?:\.[0-9]+)?/)?.[0] ?? 1);
  return { quantity: Number.isFinite(parsed) && parsed > 0 ? parsed : 1, unit: requestedUnit(unit) };
}

export function calculateLineTotal(item: PriceSearchItem, offer: PriceOffer) {
  const requested = unitQuantity(item.quantity, item.unit);
  const packageQuantity = offer.package_quantity ?? 1;
  const packageUnit = offer.package_unit ?? requested.unit;
  if (packageUnit !== requested.unit && packageUnit !== "paquete" && requested.unit !== "paquete") return null;
  const packages = packageUnit === "paquete" || requested.unit === "paquete" ? Math.ceil(requested.quantity / packageQuantity) : Math.ceil(requested.quantity / packageQuantity);
  const lineTotal = Number((packages * (offer.promo_price ?? offer.price)).toFixed(2));
  const pricePerBaseUnit = Number(((offer.promo_price ?? offer.price) / packageQuantity).toFixed(4));
  return { packages, lineTotal, pricePerBaseUnit };
}
