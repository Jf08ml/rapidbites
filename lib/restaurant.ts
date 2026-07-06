import { headers } from "next/headers";
import { auth } from "@/auth";
import { sql, pool } from "@/lib/db";
import type { PoolClient } from "@neondatabase/serverless";
import { isStaff, isSuperadmin } from "@/lib/roles";

const ADMIN_ROLES = new Set(["admin", "owner", "manager"]);

export interface StaffContext {
  tenantId: string;
  tenantSlug: string;
  userId: string;
  role: string;
}

// Resolves tenant + authenticated staff session for an API route.
// Returns null when unauthenticated, not staff, or tenant missing.
export async function requireStaff(): Promise<StaffContext | null> {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) return null;

  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) return null;

  const rows = await sql`SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1`;
  const tenantId = (rows[0] as { id: string } | undefined)?.id;
  if (!tenantId) return null;

  // Defense-in-depth: the session must belong to the subdomain's tenant.
  // (Host-only cookies + tenant-scoped login already guarantee this, but never
  // serve another tenant's data if a session somehow lands on the wrong host.)
  if (session.user.tenantId !== tenantId) return null;

  return { tenantId, tenantSlug, userId: session.user.id, role: session.user.role };
}

// Like requireStaff but only for admin-level roles (admin/owner/manager).
export async function requireAdmin(): Promise<StaffContext | null> {
  const ctx = await requireStaff();
  if (!ctx || !ADMIN_ROLES.has(ctx.role)) return null;
  return ctx;
}

// Platform superadmin gate (NOT tenant-scoped). Resolves the env-based superadmin
// session for /api/superadmin/** routes. Returns null for anyone else.
export async function requireSuperadmin(): Promise<{ email: string } | null> {
  const session = await auth();
  if (!session?.user || !isSuperadmin(session.user.role)) return null;
  return { email: session.user.email ?? "" };
}

// Recomputes a check's subtotal/tax/total from its active order lines.
// Runs inside the given transaction client when provided.
export async function recalcCheckTotals(checkId: string, client?: PoolClient): Promise<void> {
  const q = client ?? pool;
  await q.query(
    `UPDATE checks c SET
       subtotal = sub.subtotal,
       tax      = round(sub.subtotal::numeric * t.tax_rate / 10000.0),
       total    = round(sub.subtotal::numeric * t.tax_rate / 10000.0) + sub.subtotal + c.tip
     FROM tenants t,
          (SELECT COALESCE(SUM(oi.price_snapshot::bigint * oi.quantity), 0)::int AS subtotal
           FROM orders o
           JOIN order_items oi ON oi.order_id = o.id AND oi.status = 'active'
           WHERE o.check_id = $1) sub
     WHERE c.id = $1 AND t.id = c.tenant_id`,
    [checkId]
  );
}
