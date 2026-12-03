import { NextResponse, type NextRequest } from "next/server";

/** Exposes the request path to server components (used by the maintenance-mode gate). */
export function middleware(req: NextRequest) {
  const h = new Headers(req.headers);
  h.set("x-bl-path", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: h } });
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)"] };
