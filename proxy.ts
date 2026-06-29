import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { extractTenantSlug } from "@/lib/host";
import { isStaff, isSuperadmin, canAccess, defaultAreaFor } from "@/lib/roles";

// Edge-safe auth instance built from the provider-less config. It only decodes
// the JWT cookie (an "optimistic check"), so the proxy never touches the DB.
// The authoritative tenant/role checks happen in requireStaff() and pages.
const { auth } = NextAuth(authConfig);

// Dev-only: name of the cookie that "pins" the active tenant when accessing the
// app via ?slug= on a plain localhost (no subdomain needed).
const DEV_TENANT_COOKIE = "dev-tenant";
const isDev = process.env.NODE_ENV !== "production";

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const { pathname } = request.nextUrl;

  // Subdomain is always authoritative (and the only mechanism in production).
  let tenantSlug = extractTenantSlug(host);

  // ── Local dev convenience: resolve a tenant from ?slug= (pinned in a cookie) ──
  // NEVER active in production — there the subdomain is the sole source of truth,
  // so this can't be used to cross tenant boundaries on the real domain.
  let pinDevTenant: string | null = null;
  if (isDev && !tenantSlug) {
    const querySlug = request.nextUrl.searchParams.get("slug");
    if (querySlug) {
      tenantSlug = querySlug;
      pinDevTenant = querySlug; // remember it so navigation keeps working
    } else {
      tenantSlug = request.cookies.get(DEV_TENANT_COOKIE)?.value ?? null;
    }
  }

  // Protect /superadmin/** — platform-level, requires the superadmin session.
  // (Lives on the platform host, outside any tenant.)
  if (pathname.startsWith("/superadmin") && pathname !== "/superadmin/login") {
    const session = await auth();
    if (!isSuperadmin(session?.user?.role)) {
      const loginUrl = new URL("/superadmin/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Protect /admin/** — require authenticated session.
  // Exclude the login page itself, or guarding it would redirect it to itself
  // in an infinite loop (it starts with "/admin" too).
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const session = await auth();

    if (!session?.user) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("callbackUrl", request.url);
      return NextResponse.redirect(loginUrl);
    }

    // If user authenticated but not a staff role, redirect to tenant home
    if (!isStaff(session.user.role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }

    // Strict per-area access: send users lacking access to their default area.
    if (!canAccess(session.user.role, pathname)) {
      return NextResponse.redirect(new URL(defaultAreaFor(session.user.role), request.url));
    }
  }

  // Clone response headers and inject tenant slug for downstream Server Components
  const requestHeaders = new Headers(request.headers);
  if (tenantSlug) {
    requestHeaders.set("x-tenant-slug", tenantSlug);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // Persist the dev tenant so subsequent navigations (which drop ?slug=) still resolve.
  if (pinDevTenant) {
    response.cookies.set(DEV_TENANT_COOKIE, pinDevTenant, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
  }

  return response;
}

// Apply proxy to all routes except Next.js internals and static files
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.json|sw.js).*)",
  ],
};
