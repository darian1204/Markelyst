import { NextResponse, type NextRequest } from "next/server";
import { completeList, getHousehold, getListHouseholdId, getOrCreateActiveList, listCompleted, listPurchaseHistory, reuseList } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ household: null, list: null, lists: [] });
  if (request.nextUrl.searchParams.get("kind") === "history") return NextResponse.json({ lists: await listCompleted(household.id), purchases: await listPurchaseHistory(household.id) });
  return NextResponse.json({ list: await getOrCreateActiveList(household.id, user.id) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const body = await request.json() as { action?: "complete" | "reuse"; listId?: string; sourceListId?: string };
  const targetId = body.listId ?? body.sourceListId;
  if (!targetId) return NextResponse.json({ error: "Lista no especificada." }, { status: 400 });
  if (await getListHouseholdId(targetId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });
  if (body.action === "reuse") return NextResponse.json({ list: await reuseList(targetId, household.id, user.id) });
  await completeList(targetId, user.id);
  return NextResponse.json({ ok: true });
}
