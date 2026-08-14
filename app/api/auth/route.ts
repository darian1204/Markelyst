import { NextResponse, type NextRequest } from "next/server";
import { createSession, createUser, deleteSession, getRequestUser, getUserRecordByEmail, setSessionCookie, clearSessionCookie, verifyPassword, SESSION_COOKIE } from "@/lib/server/auth";
import { updateUserDisplayName } from "@/lib/data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return NextResponse.json({ user: getRequestUser(request) });
}

export async function POST(request: NextRequest) {
  const body = await request.json() as { mode?: "login" | "signup"; email?: string; password?: string };
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  if (!email || !email.includes("@") || password.length < 6) return NextResponse.json({ error: "Correo o contraseña inválidos." }, { status: 400 });

  try {
    let user;
    if (body.mode === "signup") {
      if (getUserRecordByEmail(email)) return NextResponse.json({ error: "Ya existe una cuenta con ese correo." }, { status: 409 });
      user = createUser(email, password);
    } else {
      const record = getUserRecordByEmail(email);
      if (!record || !verifyPassword(password, record.password_hash)) return NextResponse.json({ error: "El correo o la contraseña no son correctos." }, { status: 401 });
      user = { id: record.id, email: record.email, display_name: record.display_name };
    }
    const response = NextResponse.json({ user });
    setSessionCookie(response, createSession(user.id));
    return response;
  } catch (error) {
    console.error("auth error", error);
    return NextResponse.json({ error: "No se pudo completar la autenticación." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  deleteSession(request.cookies.get(SESSION_COOKIE)?.value);
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}

export async function PATCH(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json() as { displayName?: string };
  const displayName = body.displayName?.trim() ?? "";
  if (!displayName || displayName.length > 60) return NextResponse.json({ error: "El nombre de usuario debe tener entre 1 y 60 caracteres." }, { status: 400 });
  return NextResponse.json({ user: updateUserDisplayName(user.id, displayName) });
}
