import { NextResponse, type NextRequest } from "next/server";
import { deleteHouseholdProductPreference, getHousehold, getHouseholdProductPreferences, upsertHouseholdProductPreference } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import type { HouseholdProductPreferenceInput } from "@/lib/types";

export const runtime = "nodejs";

function parseInput(body: Record<string, unknown>): HouseholdProductPreferenceInput | null {
  const retailer = body.preferred_retailer === "walmart" || body.preferred_retailer === "alsuper" ? body.preferred_retailer : "";
  const quantity = body.preferred_package_quantity === null || body.preferred_package_quantity === "" ? null : Number(body.preferred_package_quantity);
  const excluded = Array.isArray(body.excluded_brands) ? body.excluded_brands.filter((entry): entry is string => typeof entry === "string") : [];
  const canonicalName = typeof body.canonical_name === "string" ? body.canonical_name.trim() : "";
  const preferredBrand = typeof body.preferred_brand === "string" ? body.preferred_brand.trim() : "";
  const packageUnit = typeof body.preferred_package_unit === "string" ? body.preferred_package_unit.trim() : "";
  if (!canonicalName || canonicalName.length > 120 || preferredBrand.length > 80 || packageUnit.length > 30 || (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10_000))) return null;
  return { canonical_name: canonicalName, preferred_brand: preferredBrand, preferred_retailer: retailer, preferred_package_quantity: quantity, preferred_package_unit: packageUnit, excluded_brands: excluded.slice(0, 8) };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ preferences: [] });
  return NextResponse.json({ preferences: await getHouseholdProductPreferences(household.id) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const input = parseInput(await request.json() as Record<string, unknown>);
  if (!input) return NextResponse.json({ error: "Preferencia inválida." }, { status: 400 });
  return NextResponse.json({ preference: await upsertHouseholdProductPreference(household.id, user.id, input) });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!household || !id) return NextResponse.json({ error: "Preferencia no especificada." }, { status: 400 });
  await deleteHouseholdProductPreference(household.id, id);
  return NextResponse.json({ ok: true });
}
