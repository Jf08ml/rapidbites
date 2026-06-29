import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { sql } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { extractTenantSlug } from "@/lib/host";
import { authConfig } from "@/auth.config";
import { verifySuperadminCredentials } from "@/lib/superadmin";

const isDev = process.env.NODE_ENV !== "production";

// Dev-only: read the "dev-tenant" cookie that proxy.ts pins from ?slug=, so a
// login works on plain localhost (where the host carries no subdomain).
function devTenantFromCookie(cookieHeader: string | null): string | null {
  if (!isDev || !cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "dev-tenant") return decodeURIComponent(rest.join("="));
  }
  return null;
}

// Full NextAuth instance (Node runtime): authConfig + the Credentials provider.
// Used by API routes, server components and server actions — never by the proxy.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      // Login is scoped to the subdomain's tenant: a user can only sign in on
      // their own restaurant's host. This is what prevents cross-tenant access.
      async authorize(credentials, request) {
        const email = (credentials?.email as string | undefined)?.trim().toLowerCase();
        const password = credentials?.password as string | undefined;
        if (!email || !password) return null;

        // Platform superadmin takes precedence: its email is reserved, so it can
        // never be shadowed by (or fall through to) a tenant user login.
        const superadmin = await verifySuperadminCredentials(email, password);
        if (superadmin) return superadmin;

        const host = request.headers.get("host") ?? "";
        const slug =
          extractTenantSlug(host) ?? devTenantFromCookie(request.headers.get("cookie"));
        if (!slug) return null; // can't log into a restaurant from a platform host

        const rows = await sql`
          SELECT u.id, u.email, u.role, u.tenant_id, u.password_hash
          FROM users u
          JOIN tenants t ON t.id = u.tenant_id
          WHERE t.slug = ${slug} AND u.email = ${email}
          LIMIT 1
        `;
        const user = rows[0] as
          | { id: string; email: string; role: string; tenant_id: string; password_hash: string | null }
          | undefined;
        if (!user) return null;

        const ok = await verifyPassword(password, user.password_hash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          role: user.role,
          tenantId: user.tenant_id,
        };
      },
    }),
  ],
});
