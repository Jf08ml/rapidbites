import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { sql } from "@/lib/db";
import { isSuperadmin } from "@/lib/roles";
import { SuperadminTenants, type TenantRow } from "@/components/SuperadminTenants";

export default async function SuperadminDashboardPage() {
  const session = await auth();
  if (!isSuperadmin(session?.user?.role)) redirect("/superadmin/login");

  const rows = await sql`
    SELECT t.id, t.slug, t.name, t.enable_delivery, t.enable_dinein, t.created_at,
           (SELECT count(*)::int FROM users u WHERE u.tenant_id = t.id)       AS user_count,
           (SELECT count(*)::int FROM menu_items m WHERE m.tenant_id = t.id)  AS menu_count,
           a.id AS admin_id, a.email AS admin_email
    FROM tenants t
    LEFT JOIN LATERAL (
      SELECT u.id, u.email FROM users u
      WHERE u.tenant_id = t.id AND u.role IN ('admin','owner','manager')
      ORDER BY u.created_at ASC
      LIMIT 1
    ) a ON true
    ORDER BY t.created_at DESC
  `;

  return (
    <main className="min-h-screen bg-bg pb-20 text-text">
      <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl">🛡️</span>
          <div>
            <h1 className="text-lg font-bold">Superadmin</h1>
            <p className="text-xs text-muted">{session!.user.email}</p>
          </div>
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/superadmin/login" });
          }}
        >
          <button className="rounded-token border border-border px-3 py-1.5 text-xs text-muted hover:text-text">Cerrar sesión</button>
        </form>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-6">
        <div className="mb-6 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">Restaurantes</h2>
          <span className="text-sm text-muted">{rows.length} en total</span>
        </div>
        <SuperadminTenants tenants={rows as TenantRow[]} />
      </div>
    </main>
  );
}
