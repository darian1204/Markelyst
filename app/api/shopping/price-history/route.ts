import { NextResponse, type NextRequest } from "next/server";
import { getHousehold, getShoppingPriceHistory } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { normalizeProductName } from "@/lib/product-utils";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  const product = request.nextUrl.searchParams.get("product")?.slice(0, 120).trim() ?? "";
  const days = Math.min(90, Math.max(1, Number(request.nextUrl.searchParams.get("days") ?? 30)));
  if (!household || !product) return NextResponse.json({ snapshots: [] });
  return NextResponse.json({ snapshots: await getShoppingPriceHistory(household.id, normalizeProductName(product), Number.isFinite(days) ? days : 30) });
}
