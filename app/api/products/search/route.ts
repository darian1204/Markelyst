import { NextResponse, type NextRequest } from "next/server";
import { getHousehold, searchHouseholdProducts } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { normalizeProductName, searchGlobalProductCatalog } from "@/lib/product-utils";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 80).trim() ?? "";
  if (query.length < 2) return NextResponse.json({ products: [] });
  const globalProducts = searchGlobalProductCatalog(query);
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ products: globalProducts });
  const householdProducts = await searchHouseholdProducts(household.id, query);
  const householdNames = new Set(householdProducts.map((product) => normalizeProductName(product.canonical_name)));
  return NextResponse.json({ products: [...householdProducts, ...globalProducts.filter((product) => !householdNames.has(normalizeProductName(product.canonical_name)))].slice(0, 5) });
}
