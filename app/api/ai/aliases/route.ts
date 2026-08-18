import { NextResponse, type NextRequest } from "next/server";
import { createProductAlias, findProductAliases, getHousehold } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { categories, type ItemCategory } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ suggestions: [] });
  const text = request.nextUrl.searchParams.get("text")?.slice(0, 500) ?? "";
  return NextResponse.json({ suggestions: await findProductAliases(household.id, [text]) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const body = await request.json() as { alias?: unknown; canonical_name?: unknown; quantity?: unknown; unit?: unknown; category?: unknown };
  const alias = typeof body.alias === "string" ? body.alias.trim() : "";
  const canonicalName = typeof body.canonical_name === "string" ? body.canonical_name.trim() : "";
  const quantity = typeof body.quantity === "string" ? body.quantity.trim() : "1";
  const unit = typeof body.unit === "string" ? body.unit.trim() : "pieza";
  const category = body.category as ItemCategory;
  if (!alias || !canonicalName || alias.length > 80 || canonicalName.length > 120 || !categories.includes(category)) return NextResponse.json({ error: "Alias inválido." }, { status: 400 });
  const productAlias = await createProductAlias(household.id, user.id, alias, canonicalName, quantity, unit, category);
  return NextResponse.json({ alias: productAlias });
}
