import type { NextAuthConfig } from "next-auth";

// Edge-safe NextAuth config: callbacks, pages and session strategy only.
// NO providers here (the Credentials provider lives in auth.ts because its
// authorize() uses node:crypto + pg, which must not enter the edge proxy bundle).
// proxy.ts builds a lightweight NextAuth instance from this config to read the JWT.
export const authConfig = {
  trustHost: true,
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/admin/login",
    error: "/admin/login",
  },
  providers: [],
  callbacks: {
    // Persist role + tenantId on the token at sign-in; they ride in the cookie
    // so the edge proxy can authorize without hitting the database.
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = (user as { role?: string }).role ?? "admin";
        token.tenantId = (user as { tenantId?: string | null }).tenantId ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      const t = token as { sub?: string; role?: string; tenantId?: string | null };
      if (session.user) {
        session.user.id = t.sub ?? "";
        session.user.role = t.role ?? "admin";
        session.user.tenantId = t.tenantId ?? null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;

export default authConfig;
