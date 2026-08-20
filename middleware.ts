import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const LANDING_COOKIE = "markelyst_landing_seen";

function redirectWithCookies(request: NextRequest, response: NextResponse, pathname: string) {
  const redirectResponse = NextResponse.redirect(new URL(pathname, request.url));
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  return redirectResponse;
}

export async function middleware(request: NextRequest) {
  const isHome = request.nextUrl.pathname === "/";
  let response = NextResponse.next({ request });

  // La primera visita recibe la landing. Después, `/` funciona como entrada
  // inteligente: login si no hay sesión y app si ya existe una.
  if (isHome && request.cookies.get(LANDING_COOKIE)?.value !== "1") {
    response.cookies.set(LANDING_COOKIE, "1", {
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 365,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return redirectWithCookies(request, response, "/login");

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (isHome) return user
    ? redirectWithCookies(request, response, "/casa/mandado")
    : redirectWithCookies(request, response, "/login");
  if (!user) return redirectWithCookies(request, response, "/login");
  return response;
}

export const config = {
  matcher: ["/", "/casa/:path*"],
};
