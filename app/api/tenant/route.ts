import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/restaurant";

// Empty string → NULL so the welcome page falls back to its defaults.
function clean(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

// Nullable text fields — empty string clears them (→ NULL).
const TEXT_FIELDS = [
  "welcome_headline",
  "welcome_subtitle",
  "welcome_banner_url",
  "welcome_hours",
  "address",
  "phone",
  // Branding images (all nullable → fall back to defaults)
  "logo_url",
  "logo_dark_url",
  "logo_horizontal_url",
  "favicon_url",
  "pwa_icon_url",
  "cover_image_url",
  "login_image_url",
  // Optional neutral overrides (nullable)
  "brand_bg",
  "brand_surface",
  "brand_text",
  "brand_muted",
] as const;

// NOT NULL branding fields — only updated when a non-empty value is sent (never set NULL).
const REQUIRED_FIELDS = [
  "brand_primary",
  "brand_secondary",
  "brand_success",
  "brand_warning",
  "brand_danger",
  "brand_info",
  "brand_font",
  "brand_radius",
  "brand_button_style",
  "default_theme",
  "currency",
  "timezone",
] as const;

const BOOL_FIELDS = ["welcome_enabled", "enable_bar", "enable_delivery", "enable_dinein", "allow_theme_toggle"] as const;

// PATCH /api/tenant — update tenant settings (welcome page content + feature
// flags), admin only. Only the fields present in the body are updated, so partial
// updates from different screens never clobber each other.
export async function PATCH(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = (await request.json()) as Record<string, unknown>;

  const sets: string[] = [];
  const values: unknown[] = [ctx.tenantId];
  const add = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };

  for (const field of BOOL_FIELDS) {
    if (field in body) add(field, Boolean(body[field]));
  }
  for (const field of TEXT_FIELDS) {
    if (field in body) add(field, clean(body[field]));
  }
  for (const field of REQUIRED_FIELDS) {
    const v = clean(body[field]);
    if (field in body && v) add(field, v); // never write NULL into a NOT NULL column
  }

  if (sets.length === 0) {
    return NextResponse.json({ error: "Nada que actualizar" }, { status: 400 });
  }

  const { rows } = await pool.query(
    `UPDATE tenants SET ${sets.join(", ")} WHERE id = $1 RETURNING id`,
    values
  );

  return NextResponse.json({ ok: true, tenant: rows[0] });
}
