import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { isStaff } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";
import { SettingsView, type SettingsTab } from "@/components/admin/SettingsView";

const VALID_TABS: SettingsTab[] = ["general", "apariencia", "bienvenida", "usuarios"];

// Admin-only by proxy convention (area not listed in AREA_ROLES).
export default async function AdminConfiguracionPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");

  const { tab } = await searchParams;
  const defaultTab: SettingsTab = VALID_TABS.includes(tab as SettingsTab) ? (tab as SettingsTab) : "general";

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Configuración"
    >
      <SettingsView
        defaultTab={defaultTab}
        tenantSlug={tenant.slug}
        currentUserId={session.user.id}
        regionalInitial={{
          currency: tenant.currency,
          timezone: tenant.timezone,
        }}
        servicesInitial={{
          enable_delivery: tenant.enable_delivery,
          enable_dinein: tenant.enable_dinein,
        }}
        welcomeInitial={{
          welcome_enabled: tenant.welcome_enabled,
          welcome_headline: tenant.welcome_headline,
          welcome_subtitle: tenant.welcome_subtitle,
          welcome_banner_url: tenant.welcome_banner_url,
          welcome_hours: tenant.welcome_hours,
          address: tenant.address,
          phone: tenant.phone,
        }}
        brandingInitial={{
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
    </AdminShell>
  );
}
