import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { StationDisplay } from "@/components/StationDisplay";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminCocinaPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");
  if (!tenant.enable_dinein) redirect("/admin");

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Cocina (KDS)"
    >
      <StationDisplay station="kitchen" streamUrl="/api/stream/cocina" emptyEmoji="🍳" emptyLabel="Sin comandas en cocina" />
    </AdminShell>
  );
}
