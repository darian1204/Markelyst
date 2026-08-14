import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "lista-mercado-session";

export function middleware(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/casa/:path*"],
};
