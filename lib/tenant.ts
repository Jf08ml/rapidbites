import { cache } from "react";
import { headers } from "next/headers";
import { sql } from "@/lib/db";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  enable_delivery: boolean;
  enable_dinein: boolean;
  enable_bar: boolean;
  tax_rate: number;     // puntos básicos: 1900 = 19.00%
  service_rate: number; // idem
  currency: string;
  timezone: string;
  address: string | null;
  phone: string | null;
  // Página de bienvenida (editable desde /admin/bienvenida)
  welcome_enabled: boolean;
  welcome_headline: string | null;
  welcome_subtitle: string | null;
  welcome_banner_url: string | null;
  welcome_hours: string | null;
  // Branding (editable desde /admin/configuracion) — ver lib/branding.ts
  logo_dark_url: string | null;
  logo_horizontal_url: string | null;
  favicon_url: string | null;
  pwa_icon_url: string | null;
  cover_image_url: string | null;
  login_image_url: string | null;
  brand_primary: string | null;
  brand_secondary: string | null;
  brand_success: string | null;
  brand_warning: string | null;
  brand_danger: string | null;
  brand_info: string | null;
  brand_bg: string | null;
  brand_surface: string | null;
  brand_text: string | null;
  brand_muted: string | null;
  brand_font: string | null;
  brand_radius: string | null;
  brand_button_style: string | null;
  default_theme: string | null;
  allow_theme_toggle: boolean;
}

// Read tenant slug injected by proxy.ts from the subdomain
export async function getTenantSlug(): Promise<string | null> {
  const headersList = await headers();
  return headersList.get("x-tenant-slug");
}

// Resolve full tenant record from the slug header. Wrapped in React `cache()` so
// the root layout, page, and metadata share a single query per request.
export const getTenant = cache(async (): Promise<Tenant | null> => {
  const slug = await getTenantSlug();
  if (!slug) return null;

  const rows = await sql`
    SELECT id, slug, name, logo_url,
           enable_delivery, enable_dinein, enable_bar, tax_rate, service_rate, currency, timezone,
           address, phone,
           welcome_enabled, welcome_headline, welcome_subtitle,
           welcome_banner_url, welcome_hours,
           logo_dark_url, logo_horizontal_url, favicon_url, pwa_icon_url,
           cover_image_url, login_image_url,
           brand_primary, brand_secondary, brand_success, brand_warning,
           brand_danger, brand_info, brand_bg, brand_surface, brand_text, brand_muted,
           brand_font, brand_radius, brand_button_style, default_theme, allow_theme_toggle
    FROM tenants
    WHERE slug = ${slug}
    LIMIT 1
  `;

  return (rows[0] as Tenant) ?? null;
});

// Resolve tenantId directly (used in API routes for data isolation)
export async function getTenantId(): Promise<string | null> {
  const tenant = await getTenant();
  return tenant?.id ?? null;
}
