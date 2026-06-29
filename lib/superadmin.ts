import { timingSafeEqual } from "node:crypto";
import { verifyPassword } from "@/lib/password";
import { SUPERADMIN_ROLE } from "@/lib/roles";

// Platform superadmin = a single credential held in environment variables, NOT a
// database row. It operates above all tenants (manage restaurants, reset their
// admin passwords). Node-only module (uses node:crypto + lib/password): import
// it only from auth.ts / route handlers — never the edge proxy bundle.
//
// Configure with either:
//   SUPERADMIN_EMAIL          (required)
//   SUPERADMIN_PASSWORD_HASH  (preferred — scrypt hash from scripts/hash-password.ts)
//   SUPERADMIN_PASSWORD       (plaintext, dev convenience fallback)

export interface SuperadminUser {
  id: string;
  email: string;
  role: typeof SUPERADMIN_ROLE;
  tenantId: null;
}

export function getSuperadminEmail(): string | null {
  return process.env.SUPERADMIN_EMAIL?.trim().toLowerCase() || null;
}

function constantTimeEquals(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// Returns a superadmin session user when the credentials match the reserved
// platform email + configured secret, otherwise null. The email is reserved:
// callers should try this BEFORE tenant login so it can't be shadowed.
export async function verifySuperadminCredentials(
  email: string,
  password: string
): Promise<SuperadminUser | null> {
  const saEmail = getSuperadminEmail();
  if (!saEmail || email !== saEmail) return null;

  const hash = process.env.SUPERADMIN_PASSWORD_HASH;
  let ok = false;
  if (hash) {
    ok = await verifyPassword(password, hash);
  } else if (process.env.SUPERADMIN_PASSWORD) {
    ok = constantTimeEquals(password, process.env.SUPERADMIN_PASSWORD);
  }
  if (!ok) return null;

  return { id: "superadmin", email: saEmail, role: SUPERADMIN_ROLE, tenantId: null };
}
