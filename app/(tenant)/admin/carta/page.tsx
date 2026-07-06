import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { MenuManager } from "@/components/MenuManager";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminCartaPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");

  const rows = await sql`
    SELECT id, name, description, price, category, emoji, available, image_url, station, created_at
    FROM menu_items
    WHERE tenant_id = ${tenant.id}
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
      title="Carta / Menú"
    >
      <MenuManager initialItems={rows as MenuItem[]} initialEnableBar={tenant.enable_bar} currency={tenant.currency} />
    </AdminShell>
  );
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  available: boolean;
  image_url: string | null;
  station: "kitchen" | "bar";
  created_at: string;
}
