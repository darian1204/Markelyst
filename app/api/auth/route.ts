import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/server/auth";
import { updateUserDisplayName } from "@/lib/data";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ user: await getSessionUser() });
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { mode?: "login" | "signup"; email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    if (!email || !email.includes("@") || password.length < 6) return NextResponse.json({ error: "Correo o contraseña inválidos." }, { status: 400 });

    const supabase = await createSupabaseServerClient();
    const result = body.mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { data: { display_name: email.split("@")[0] } } })
      : await supabase.auth.signInWithPassword({ email, password });

    if (result.error) {
      const message = body.mode === "signup" && result.error.message.toLowerCase().includes("already")
        ? "Ya existe una cuenta con ese correo."
        : body.mode === "login"
          ? "El correo o la contraseña no son correctos."
          : result.error.message;
      return NextResponse.json({ error: message }, { status: body.mode === "signup" ? 409 : 401 });
    }

    const user = result.data.user;
    if (!user?.email) return NextResponse.json({ error: "Supabase no devolvió el usuario." }, { status: 500 });
    const profile = await getSessionUser();
    return NextResponse.json({ user: profile ?? { id: user.id, email: user.email, display_name: user.user_metadata?.display_name ?? user.email.split("@")[0] }, needsEmailConfirmation: !result.data.session });
  } catch (error) {
    console.error("supabase auth error", error);
    return NextResponse.json({ error: "No se pudo conectar con Supabase. Verifica las variables de Vercel y que hayas ejecutado supabase/schema.sql." }, { status: 500 });
  }
}

export async function DELETE() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) return NextResponse.json({ error: "No se pudo cerrar la sesión." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const body = await request.json() as { displayName?: string };
  const displayName = body.displayName?.trim() ?? "";
  if (!displayName || displayName.length > 60) return NextResponse.json({ error: "El nombre de usuario debe tener entre 1 y 60 caracteres." }, { status: 400 });
  return NextResponse.json({ user: await updateUserDisplayName(user.id, displayName) });
}
