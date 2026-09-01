import { NextResponse, type NextRequest } from "next/server";
import { completeList, getHousehold, getListHouseholdId, getOrCreateActiveList, listCompleted, listPurchaseHistory, reuseList } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ user, household: null, list: null, lists: [], purchases: [] });
  if (request.nextUrl.searchParams.get("kind") === "history") {
    const [lists, purchases] = await Promise.all([listCompleted(household.id), listPurchaseHistory(household.id)]);
    return NextResponse.json({ user, household, lists, purchases });
  }
  return NextResponse.json({ user, household, list: await getOrCreateActiveList(household.id, user.id) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const body = await request.json().catch(() => null) as { action?: "complete" | "reuse"; listId?: string; sourceListId?: string } | null;
  if (!body || (body.action !== "complete" && body.action !== "reuse")) return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  const targetId = body.action === "reuse" ? body.sourceListId : body.listId;
  if (!targetId) return NextResponse.json({ error: "Lista no especificada." }, { status: 400 });
  if (await getListHouseholdId(targetId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });
  if (body.action === "reuse") return NextResponse.json({ list: await reuseList(targetId, household.id, user.id) });
  await completeList(targetId, user.id);
  return NextResponse.json({ ok: true });
}
