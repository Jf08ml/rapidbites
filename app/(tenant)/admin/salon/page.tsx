import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { SalonBoard } from "@/components/SalonBoard";
import { AdminShell } from "@/components/admin/AdminShell";

export interface SalonMenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  emoji: string;
}

export default async function AdminSalonPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");
  if (!tenant.enable_dinein) redirect("/admin");

  const menu = await sql`
    SELECT id, name, price, category, emoji
    FROM menu_items
    WHERE tenant_id = ${tenant.id} AND available = true
    ORDER BY category, name
  `;

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Salón"
    >
      <SalonBoard
        menu={menu as SalonMenuItem[]}
        taxRate={tenant.tax_rate}
        currentUserId={session.user.id}
        currentRole={session.user.role}
        currency={tenant.currency}
      />
    </AdminShell>
  );
}
