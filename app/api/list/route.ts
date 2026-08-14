import { NextResponse, type NextRequest } from "next/server";
import { completeList, getHousehold, getListHouseholdId, getOrCreateActiveList, listCompleted, listPurchaseHistory, reuseList } from "@/lib/data";
import { getRequestUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = getHousehold(user.id);
  if (!household) return NextResponse.json({ household: null, list: null, lists: [] });
  if (request.nextUrl.searchParams.get("kind") === "history") return NextResponse.json({ lists: listCompleted(household.id), purchases: listPurchaseHistory(household.id) });
  return NextResponse.json({ list: getOrCreateActiveList(household.id, user.id) });
}

export async function POST(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const body = await request.json() as { action?: "complete" | "reuse"; listId?: string; sourceListId?: string };
  const targetId = body.listId ?? body.sourceListId;
  if (!targetId) return NextResponse.json({ error: "Lista no especificada." }, { status: 400 });
  if (getListHouseholdId(targetId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });
  if (body.action === "reuse") return NextResponse.json({ list: reuseList(targetId, household.id, user.id) });
  completeList(targetId, user.id);
  return NextResponse.json({ ok: true });
}
