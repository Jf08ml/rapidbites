import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { isStaff } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";
import { HistoryView } from "@/components/HistoryView";

// Admin-only por convención del proxy (área sin rol extra en lib/roles.ts).
export default async function AdminHistorialPage() {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Historial"
    >
      <p className="mb-6 text-sm text-muted">
        Pedidos a domicilio y cuentas de mesa registrados. Úsalo para limpiar datos de prueba —
        eliminar un registro no se puede deshacer.
      </p>
      <HistoryView currency={tenant.currency} timezone={tenant.timezone} tenantName={tenant.name} />
    </AdminShell>
  );
}
