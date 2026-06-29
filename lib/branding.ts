import type { Tenant } from "@/lib/tenant";

// Per-tenant branding: curated fonts, radius scale, and serialization of a tenant's
// brand into CSS variables injected at the document root (see app/layout.tsx).
// Pure module (no server-only imports) so it can be used anywhere.

export type ThemeMode = "light" | "dark";

// Curated Google Fonts (loaded in app/layout.tsx via next/font). `varName` is the
// CSS variable next/font exposes for each family; `--font-active` points at it.
export const BRAND_FONTS = {
  geist: { label: "Geist", varName: "--font-geist" },
  inter: { label: "Inter", varName: "--font-inter" },
  poppins: { label: "Poppins", varName: "--font-poppins" },
  montserrat: { label: "Montserrat", varName: "--font-montserrat" },
  jakarta: { label: "Plus Jakarta Sans", varName: "--font-jakarta" },
  nunito: { label: "Nunito", varName: "--font-nunito" },
} as const;

export type BrandFont = keyof typeof BRAND_FONTS;

export const RADIUS_SCALE: Record<string, string> = {
  none: "0px",
  sm: "0.375rem",
  md: "0.5rem",
  lg: "0.75rem",
  xl: "1rem",
  full: "1.5rem",
};

export const BUTTON_STYLES = ["solid", "soft", "outline"] as const;

export function brandFontKey(value: string | null | undefined): BrandFont {
  return value && value in BRAND_FONTS ? (value as BrandFont) : "geist";
}

// Relative luminance → pick black/white text for contrast on a brand color.
export function onColor(hex: string | null | undefined): string {
  if (!hex) return "#ffffff";
  const m = hex.replace("#", "");
  const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  // Perceived luminance (sRGB) — threshold 0.6 favors white on mid tones.
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? "#0f172a" : "#ffffff";
}

// Tenant brand fields with defaults (used when a tenant row is partial/legacy).
export function resolveMode(value: string | null | undefined): ThemeMode {
  return value === "light" ? "light" : "dark";
}

// Serializes a tenant's brand into a `:root { … }` CSS variable declaration block.
// Only brand-level vars are set here; neutral defaults live in globals.css and are
// optionally overridden by brand_bg/surface/text/muted.
export function brandingCssVars(t: Tenant | null): string {
  if (!t) return "";
  const decls: string[] = [];
  const set = (name: string, value: string | null | undefined) => {
    if (value) decls.push(`${name}:${value}`);
  };

  set("--primary", t.brand_primary);
  set("--on-primary", onColor(t.brand_primary));
  set("--secondary", t.brand_secondary);
  set("--on-secondary", onColor(t.brand_secondary));
  set("--success", t.brand_success);
  set("--warning", t.brand_warning);
  set("--danger", t.brand_danger);
  set("--info", t.brand_info);

  set("--bg", t.brand_bg);
  set("--surface", t.brand_surface);
  set("--text", t.brand_text);
  set("--muted", t.brand_muted);

  if (t.brand_radius && RADIUS_SCALE[t.brand_radius]) {
    decls.push(`--radius:${RADIUS_SCALE[t.brand_radius]}`);
  }
  const font = BRAND_FONTS[brandFontKey(t.brand_font)];
  decls.push(`--font-active:var(${font.varName})`);

  return decls.join(";");
}
