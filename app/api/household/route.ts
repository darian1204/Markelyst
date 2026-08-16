import { NextResponse } from "next/server";
import { createHouseholdForFirstUser, getHousehold, getMembers, joinHouseholdByAccessCode, updateHouseholdName } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  return NextResponse.json({ user, household, members: household ? await getMembers(household.id) : [] });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json() as { action?: "create" | "join"; accessCode?: string };
  try {
    const household = body.action === "join" ? await joinHouseholdByAccessCode(body.accessCode ?? "") : await createHouseholdForFirstUser();
    return NextResponse.json({ household });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo configurar la casa." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household || household.owner_id !== user.id) return NextResponse.json({ error: "Solo el propietario puede editar la casa." }, { status: 403 });
  const body = await request.json() as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name || name.length > 60) return NextResponse.json({ error: "El nombre debe tener entre 1 y 60 caracteres." }, { status: 400 });
  return NextResponse.json({ household: await updateHouseholdName(household.id, name) });
}
