import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { CashRegister } from "@/components/CashRegister";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminCajaPage() {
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
      title="Caja"
    >
      <CashRegister currency={tenant.currency} tenantName={tenant.name} />
    </AdminShell>
  );
}
