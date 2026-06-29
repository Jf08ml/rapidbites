import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { isStaff } from "@/lib/roles";
import { WelcomeManager } from "@/components/WelcomeManager";
import { AdminShell } from "@/components/admin/AdminShell";

// Admin-only por convención del proxy (área sin rol extra en lib/roles.ts).
export default async function AdminBienvenidaPage() {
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
      title="Página de bienvenida"
    >
      <p className="mb-6 text-sm text-muted">
        Personaliza lo que ven tus clientes al entrar a <span className="text-text">{tenant.slug}</span>. Esta
        página se muestra en la raíz de tu restaurante; la carta vive en <span className="text-text">/pedido</span>.
      </p>
      <WelcomeManager
        initial={{
          welcome_enabled: tenant.welcome_enabled,
          welcome_headline: tenant.welcome_headline,
          welcome_subtitle: tenant.welcome_subtitle,
          welcome_banner_url: tenant.welcome_banner_url,
          welcome_hours: tenant.welcome_hours,
          address: tenant.address,
          phone: tenant.phone,
        }}
      />
    </AdminShell>
  );
}
