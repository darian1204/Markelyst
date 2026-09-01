import { NextResponse } from "next/server";
import { ACTIVE_HOUSEHOLD_COOKIE, createHouseholdForUser, getHousehold, getHouseholds, getMembers, joinHouseholdByAccessCode, regenerateHouseholdAccessCode, updateHouseholdName } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const households = await getHouseholds(user.id);
  const household = await getHousehold(user.id, undefined, households);
  const response = NextResponse.json({ user, household, households, members: household ? await getMembers(household.id) : [] });
  if (household) response.cookies.set(ACTIVE_HOUSEHOLD_COOKIE, household.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json().catch(() => null) as { action?: "create" | "join" | "regenerate-token"; accessCode?: string; name?: string } | null;
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  try {
    if (body.action === "regenerate-token") {
      const current = await getHousehold(user.id);
      if (!current) return NextResponse.json({ error: "Primero crea o únete a una casa." }, { status: 400 });
      if (current.owner_id !== user.id) return NextResponse.json({ error: "Solo el propietario puede regenerar el código." }, { status: 403 });
      return NextResponse.json({ household: await regenerateHouseholdAccessCode(current.id) });
    }
    if (body.action !== "join" && body.action !== "create") return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
    const household = body.action === "join" ? await joinHouseholdByAccessCode(body.accessCode ?? "") : await createHouseholdForUser(body.name ?? "Mi casa");
    const response = NextResponse.json({ household });
    response.cookies.set(ACTIVE_HOUSEHOLD_COOKIE, household.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo configurar la casa." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json().catch(() => null) as { action?: "switch"; householdId?: string; name?: string } | null;
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  if (body.action === "switch") {
    const household = body.householdId ? (await getHouseholds(user.id)).find((entry) => entry.id === body.householdId) : null;
    if (!household) return NextResponse.json({ error: "Casa no disponible." }, { status: 403 });
    const response = NextResponse.json({ household });
    response.cookies.set(ACTIVE_HOUSEHOLD_COOKIE, household.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return response;
  }
  if (body.action !== undefined) return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 60) return NextResponse.json({ error: "El nombre debe tener entre 1 y 60 caracteres." }, { status: 400 });
  return NextResponse.json({ household: await updateHouseholdName(household.id, name) });
}
