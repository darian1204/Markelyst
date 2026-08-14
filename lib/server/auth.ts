import "server-only";

import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "./database";

export const SESSION_COOKIE = "lista-mercado-session";
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 10;

export type AuthUser = { id: string; email: string; display_name: string | null };

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createUser(email: string, password: string) {
  const database = getDatabase();
  const user = { id: randomUUID(), email: email.trim().toLowerCase(), displayName: email.split("@")[0], createdAt: new Date().toISOString() };
  database.prepare("INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(user.id, user.email, hashPassword(password), user.displayName, user.createdAt);
  return getUserById(user.id)!;
}

export function getUserByEmail(email: string) {
  return getDatabase().prepare("SELECT id, email, display_name FROM users WHERE email = ? COLLATE NOCASE").get(email.trim()) as AuthUser | undefined;
}

export function getUserRecordByEmail(email: string) {
  return getDatabase().prepare("SELECT id, email, password_hash, display_name FROM users WHERE email = ? COLLATE NOCASE").get(email.trim()) as (AuthUser & { password_hash: string }) | undefined;
}

export function getUserById(id: string) {
  return getDatabase().prepare("SELECT id, email, display_name FROM users WHERE id = ?").get(id) as AuthUser | undefined;
}

export function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  getDatabase().prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashToken(token), userId, null);
  return token;
}

export function deleteSession(token: string | undefined) {
  if (token) getDatabase().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export function getUserFromToken(token: string | undefined) {
  if (!token) return null;
  const row = getDatabase().prepare(`
    SELECT users.id, users.email, users.display_name
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND (sessions.expires_at IS NULL OR sessions.expires_at > ?)
  `).get(hashToken(token), new Date().toISOString()) as AuthUser | undefined;
  return row ?? null;
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  return getUserFromToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export function getRequestUser(request: NextRequest) {
  return getUserFromToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PERSISTENT_COOKIE_MAX_AGE,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
}
