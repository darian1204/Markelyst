import "server-only";

import { randomUUID } from "node:crypto";
import { getDatabase } from "./server/database";
import type { Household, HouseholdMember, Profile, PurchaseHistoryItem, ShoppingItem, ShoppingList, ItemDraft } from "./types";

export type { ItemDraft } from "./types";

const listColumns = "id, household_id, title, status, note, created_by, completed_by, created_at, updated_at, completed_at";
const itemColumns = "id, shopping_list_id, name, quantity, unit, category, note, is_purchased, added_by, purchased_by, created_at, updated_at, purchased_at";
const qualifiedItemColumns = itemColumns.split(", ").map((column) => `shopping_items.${column}`).join(", ");

function listWithProfiles(row: ShoppingList) {
  const database = getDatabase();
  const profiles = database.prepare("SELECT id, display_name FROM users WHERE id IN (?, ?)").all(row.created_by, row.completed_by ?? "") as Profile[];
  const map = new Map(profiles.map((profile) => [profile.id, profile]));
  return { ...row, created_by_profile: map.get(row.created_by), completed_by_profile: row.completed_by ? map.get(row.completed_by) ?? null : null };
}

function itemWithProfiles(row: ShoppingItem) {
  const database = getDatabase();
  const profiles = database.prepare("SELECT id, display_name FROM users WHERE id IN (?, ?)").all(row.added_by, row.purchased_by ?? "") as Profile[];
  const map = new Map(profiles.map((profile) => [profile.id, profile]));
  return { ...row, is_purchased: Boolean(row.is_purchased), added_by_profile: map.get(row.added_by), purchased_by_profile: row.purchased_by ? map.get(row.purchased_by) ?? null : null };
}

export function getHousehold(userId: string): Household | null {
  return (getDatabase().prepare(`
    SELECT h.id, h.name, h.access_code, h.owner_id, h.created_at
    FROM household_members m JOIN households h ON h.id = m.household_id
    WHERE m.user_id = ? LIMIT 1
  `).get(userId) as Household | undefined) ?? null;
}

export function getMembers(householdId: string): HouseholdMember[] {
  return getDatabase().prepare(`
    SELECT m.household_id, u.id, u.display_name, m.role, m.created_at
    FROM household_members m JOIN users u ON u.id = m.user_id
    WHERE m.household_id = ? ORDER BY m.created_at
  `).all(householdId) as HouseholdMember[];
}

function makeAccessCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

export function createHouseholdForFirstUser(userId: string) {
  const database = getDatabase();
  const existing = getHousehold(userId);
  if (existing) return existing;
  const anyHousehold = database.prepare("SELECT id FROM households LIMIT 1").get();
  if (anyHousehold) throw new Error("La casa ya existe. Únete usando su código de acceso.");
  const household: Household = { id: randomUUID(), name: "Mi casa", access_code: makeAccessCode(), owner_id: userId, created_at: new Date().toISOString() };
  const transaction = database.transaction(() => {
    database.prepare("INSERT INTO households (id, name, access_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)").run(household.id, household.name, household.access_code, household.owner_id, household.created_at);
    database.prepare("INSERT INTO household_members (household_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)").run(household.id, userId, household.created_at);
  });
  transaction();
  return household;
}

export function joinHouseholdByAccessCode(userId: string, accessCode: string) {
  const database = getDatabase();
  const household = database.prepare("SELECT id, name, access_code, owner_id, created_at FROM households WHERE access_code = ? COLLATE NOCASE").get(accessCode.trim().toUpperCase()) as Household | undefined;
  if (!household) throw new Error("El código de acceso no existe.");
  database.prepare("INSERT OR IGNORE INTO household_members (household_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)").run(household.id, userId, new Date().toISOString());
  return household;
}

export function getOrCreateActiveList(householdId: string, userId: string): ShoppingList {
  const database = getDatabase();
  const active = database.prepare(`SELECT ${listColumns} FROM shopping_lists WHERE household_id = ? AND status = 'active' LIMIT 1`).get(householdId) as ShoppingList | undefined;
  if (active) return listWithProfiles(active);
  const now = new Date().toISOString();
  const list: ShoppingList = { id: randomUUID(), household_id: householdId, title: `Mandado del ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" }).format(new Date())}`, status: "active", note: null, created_by: userId, completed_by: null, created_at: now, updated_at: now, completed_at: null };
  database.prepare(`INSERT INTO shopping_lists (${listColumns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(list.id, list.household_id, list.title, list.status, list.note, list.created_by, list.completed_by, list.created_at, list.updated_at, list.completed_at);
  return listWithProfiles(list);
}

export function getItems(listId: string, includePurchased = true): ShoppingItem[] {
  const purchasedFilter = includePurchased ? "" : " AND is_purchased = 0";
  const rows = getDatabase().prepare(`SELECT ${itemColumns} FROM shopping_items WHERE shopping_list_id = ?${purchasedFilter} ORDER BY is_purchased ASC, created_at ASC`).all(listId) as ShoppingItem[];
  return rows.map(itemWithProfiles);
}

export function addItem(listId: string, userId: string, draft: ItemDraft) {
  const database = getDatabase();
  const now = new Date().toISOString();
  const item = { id: randomUUID(), shopping_list_id: listId, ...draft, is_purchased: 0, added_by: userId, purchased_by: null, created_at: now, updated_at: now, purchased_at: null };
  database.prepare(`INSERT INTO shopping_items (${itemColumns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(item.id, item.shopping_list_id, item.name, item.quantity, item.unit, item.category, item.note, item.is_purchased, item.added_by, item.purchased_by, item.created_at, item.updated_at, item.purchased_at);
  database.prepare("UPDATE shopping_lists SET updated_at = ? WHERE id = ?").run(now, listId);
  return itemWithProfiles(database.prepare(`SELECT ${itemColumns} FROM shopping_items WHERE id = ?`).get(item.id) as ShoppingItem);
}

export function updateItem(itemId: string, changes: Partial<ItemDraft>) {
  const allowed = Object.entries(changes).filter(([key, value]) => ["name", "quantity", "unit", "category", "note"].includes(key) && value !== undefined);
  if (!allowed.length) return getDatabase().prepare(`SELECT ${itemColumns} FROM shopping_items WHERE id = ?`).get(itemId) as ShoppingItem;
  const now = new Date().toISOString();
  const assignments = allowed.map(([key]) => `${key} = ?`).join(", ");
  getDatabase().prepare(`UPDATE shopping_items SET ${assignments}, updated_at = ? WHERE id = ?`).run(...allowed.map(([, value]) => value), now, itemId);
  return itemWithProfiles(getDatabase().prepare(`SELECT ${itemColumns} FROM shopping_items WHERE id = ?`).get(itemId) as ShoppingItem);
}

export function setItemPurchased(itemId: string, userId: string, purchasedAt: string) {
  const database = getDatabase();
  const current = database.prepare("SELECT is_purchased FROM shopping_items WHERE id = ?").get(itemId) as { is_purchased: number } | undefined;
  if (!current) throw new Error("Producto no encontrado.");
  const purchased = !Boolean(current.is_purchased);
  const now = new Date().toISOString();
  database.prepare("UPDATE shopping_items SET is_purchased = ?, purchased_at = ?, purchased_by = ?, updated_at = ? WHERE id = ?").run(purchased ? 1 : 0, purchased ? purchasedAt : null, purchased ? userId : null, now, itemId);
  return itemWithProfiles(database.prepare(`SELECT ${itemColumns} FROM shopping_items WHERE id = ?`).get(itemId) as ShoppingItem);
}

export function removeItem(itemId: string) {
  getDatabase().prepare("DELETE FROM shopping_items WHERE id = ?").run(itemId);
}

export function completeList(listId: string, userId: string) {
  const now = new Date().toISOString();
  getDatabase().prepare("UPDATE shopping_lists SET status = 'completed', completed_at = ?, completed_by = ?, updated_at = ? WHERE id = ? AND status = 'active'").run(now, userId, now, listId);
}

export function listCompleted(householdId: string) {
  const rows = getDatabase().prepare(`SELECT ${listColumns} FROM shopping_lists WHERE household_id = ? AND status = 'completed' ORDER BY completed_at DESC`).all(householdId) as ShoppingList[];
  return rows.map(listWithProfiles);
}

export function listPurchaseHistory(householdId: string): PurchaseHistoryItem[] {
  const rows = getDatabase().prepare(`
    SELECT ${qualifiedItemColumns}, shopping_lists.title AS list_title
    FROM shopping_items JOIN shopping_lists ON shopping_lists.id = shopping_items.shopping_list_id
    WHERE shopping_lists.household_id = ? AND shopping_items.is_purchased = 1 AND shopping_items.purchased_at IS NOT NULL
    ORDER BY shopping_items.purchased_at DESC
  `).all(householdId) as PurchaseHistoryItem[];
  return rows.map(itemWithProfiles) as PurchaseHistoryItem[];
}

export function reuseList(sourceListId: string, householdId: string, userId: string) {
  const sourceItems = getItems(sourceListId);
  const activeList = getOrCreateActiveList(householdId, userId);
  const currentNames = new Set(getItems(activeList.id).map((item) => item.name.trim().toLocaleLowerCase()));
  const database = getDatabase();
  const insert = database.prepare(`INSERT INTO shopping_items (${itemColumns}) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?, ?, NULL)`);
  const now = new Date().toISOString();
  const transaction = database.transaction(() => sourceItems.forEach((item) => {
    const key = item.name.trim().toLocaleLowerCase();
    if (currentNames.has(key)) return;
    currentNames.add(key);
    insert.run(randomUUID(), activeList.id, item.name, item.quantity, item.unit, item.category, item.note ?? "", userId, now, now);
  }));
  transaction();
  return activeList;
}

export function updateHouseholdName(householdId: string, name: string) {
  getDatabase().prepare("UPDATE households SET name = ? WHERE id = ?").run(name, householdId);
  return getDatabase().prepare("SELECT id, name, access_code, owner_id, created_at FROM households WHERE id = ?").get(householdId) as Household;
}

export function updateUserDisplayName(userId: string, displayName: string) {
  getDatabase().prepare("UPDATE users SET display_name = ? WHERE id = ?").run(displayName, userId);
  return getDatabase().prepare("SELECT id, email, display_name FROM users WHERE id = ?").get(userId);
}

export function getListHouseholdId(listId: string) {
  return (getDatabase().prepare("SELECT household_id FROM shopping_lists WHERE id = ?").get(listId) as { household_id: string } | undefined)?.household_id;
}

export function getItemHouseholdId(itemId: string) {
  return (getDatabase().prepare("SELECT shopping_lists.household_id FROM shopping_items JOIN shopping_lists ON shopping_lists.id = shopping_items.shopping_list_id WHERE shopping_items.id = ?").get(itemId) as { household_id: string } | undefined)?.household_id;
}
