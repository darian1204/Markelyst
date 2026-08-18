import { NextResponse, type NextRequest } from "next/server";
import { getHousehold, searchHouseholdProducts } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 80).trim() ?? "";
  if (query.length < 2) return NextResponse.json({ products: [] });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ products: [] });
  return NextResponse.json({ products: await searchHouseholdProducts(household.id, query) });
}
