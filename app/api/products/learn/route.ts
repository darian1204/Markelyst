import { NextResponse } from "next/server";
import { getHousehold, upsertHouseholdProduct } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { categories, type HouseholdProductInput } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const body = await request.json() as Partial<Record<keyof HouseholdProductInput, unknown>>;
  const input: HouseholdProductInput = {
    alias: typeof body.alias === "string" ? body.alias.trim() : "",
    canonical_name: typeof body.canonical_name === "string" ? body.canonical_name.trim() : "",
    quantity: typeof body.quantity === "string" ? body.quantity.trim() : "1",
    unit: typeof body.unit === "string" ? body.unit.trim() : "pieza",
    category: body.category as HouseholdProductInput["category"],
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  if (!input.canonical_name || input.canonical_name.length > 120 || input.alias.length > 120 || input.quantity.length > 30 || input.unit.length > 30 || input.note.length > 160 || !categories.includes(input.category)) {
    return NextResponse.json({ error: "Producto aprendido inválido." }, { status: 400 });
  }
  return NextResponse.json({ product: await upsertHouseholdProduct(household.id, user.id, input) });
}
