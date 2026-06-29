import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { isStaff } from "@/lib/roles";
import { BrandingManager } from "@/components/BrandingManager";
import { AdminShell } from "@/components/admin/AdminShell";

// Admin-only by proxy convention (area not listed in AREA_ROLES).
export default async function AdminConfiguracionPage() {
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
      title="Apariencia y marca"
    >
      <div className="mx-auto max-w-2xl">
        <p className="mb-6 text-sm text-muted">
          Personaliza el branding de <span className="text-text">{tenant.name}</span>. Los cambios
          se aplican a toda la app y a la PWA (icono, favicon, nombre y color del navegador).
        </p>
        <BrandingManager
          initial={{
            logo_url: tenant.logo_url,
            logo_dark_url: tenant.logo_dark_url,
            logo_horizontal_url: tenant.logo_horizontal_url,
            favicon_url: tenant.favicon_url,
            pwa_icon_url: tenant.pwa_icon_url,
            cover_image_url: tenant.cover_image_url,
            login_image_url: tenant.login_image_url,
            brand_primary: tenant.brand_primary,
            brand_secondary: tenant.brand_secondary,
            brand_success: tenant.brand_success,
            brand_warning: tenant.brand_warning,
            brand_danger: tenant.brand_danger,
            brand_info: tenant.brand_info,
            brand_bg: tenant.brand_bg,
            brand_surface: tenant.brand_surface,
            brand_text: tenant.brand_text,
            brand_muted: tenant.brand_muted,
            brand_font: tenant.brand_font,
            brand_radius: tenant.brand_radius,
            brand_button_style: tenant.brand_button_style,
            default_theme: tenant.default_theme,
            allow_theme_toggle: tenant.allow_theme_toggle,
          }}
        />
      </div>
    </AdminShell>
  );
}
