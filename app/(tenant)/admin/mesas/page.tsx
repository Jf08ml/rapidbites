import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { TablesManager } from "@/components/TablesManager";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminMesasPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");
  if (!tenant.enable_dinein) redirect("/admin");

  const proto = process.env.NODE_ENV === "production" ? "https" : "http";
  const baseUrl = `${proto}://${tenant.slug}.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000"}`;

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Mesas"
    >
      <TablesManager baseUrl={baseUrl} />
    </AdminShell>
  );
}
