import { NextResponse, type NextRequest } from "next/server";
import { addItem, getHousehold, getItemHouseholdId, getItems, getListHouseholdId, removeItem, setItemPurchased, updateItem, type ItemDraft } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const currentUser = await getSessionUser();
  const listId = request.nextUrl.searchParams.get("listId");
  if (!currentUser || !listId) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  const household = await getHousehold(currentUser.id);
  if (!household || await getListHouseholdId(listId) !== household.id) return NextResponse.json({ error: "Lista no disponible." }, { status: 403 });
  return NextResponse.json({ items: await getItems(listId, request.nextUrl.searchParams.get("includePurchased") === "true") });
}

export async function POST(request: Request) {
  const currentUser = await getSessionUser();
  if (!currentUser) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json() as { listId?: string; draft?: ItemDraft };
  const household = await getHousehold(currentUser.id);
  if (!household || !body.listId || await getListHouseholdId(body.listId) !== household.id || !body.draft?.name?.trim()) return NextResponse.json({ error: "Producto inválido." }, { status: 400 });
  return NextResponse.json({ item: await addItem(body.listId, currentUser.id, body.draft) });
}

export async function PATCH(request: Request) {
  const currentUser = await getSessionUser();
  if (!currentUser) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json() as { itemId?: string; action?: "toggle"; changes?: Partial<ItemDraft>; purchasedAt?: string };
  const household = await getHousehold(currentUser.id);
  if (!household || !body.itemId || await getItemHouseholdId(body.itemId) !== household.id) return NextResponse.json({ error: "Producto no disponible." }, { status: 403 });
  if (body.action === "toggle") {
    const purchasedAt = body.purchasedAt ? new Date(body.purchasedAt) : null;
    if (!purchasedAt || Number.isNaN(purchasedAt.getTime())) return NextResponse.json({ error: "Fecha de compra inválida." }, { status: 400 });
    return NextResponse.json({ item: await setItemPurchased(body.itemId, currentUser.id, purchasedAt.toISOString()) });
  }
  return NextResponse.json({ item: await updateItem(body.itemId, body.changes ?? {}) });
}

export async function DELETE(request: NextRequest) {
  const currentUser = await getSessionUser();
  if (!currentUser) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const itemId = request.nextUrl.searchParams.get("itemId");
  const household = await getHousehold(currentUser.id);
  if (!household || !itemId || await getItemHouseholdId(itemId) !== household.id) return NextResponse.json({ error: "Producto no disponible." }, { status: 403 });
  await removeItem(itemId);
  return NextResponse.json({ ok: true });
}
