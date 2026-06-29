import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "@/lib/db";

// Per-tenant PWA manifest. The browser fetches this same-origin (subdomain in prod,
// or with the dev-tenant cookie in dev), so proxy.ts injects x-tenant-slug and we
// can brand name / icons / colors. Falls back to the platform defaults.
export async function GET() {
  const h = await headers();
  const slug = h.get("x-tenant-slug");

  let name = "RapidBites";
  let themeColor = "#f97316";
  let bgColor = "#0b1120";
  let icon = "/icons/icon-192.png";
  let icon512 = "/icons/icon-512.png";

  if (slug) {
    const rows = await sql`
      SELECT name, pwa_icon_url, brand_primary, brand_bg
      FROM tenants WHERE slug = ${slug} LIMIT 1
    `;
    const t = rows[0] as
      | { name: string; pwa_icon_url: string | null; brand_primary: string | null; brand_bg: string | null }
      | undefined;
    if (t) {
      name = t.name;
      themeColor = t.brand_primary ?? themeColor;
      bgColor = t.brand_bg ?? bgColor;
      if (t.pwa_icon_url) {
        icon = t.pwa_icon_url;
        icon512 = t.pwa_icon_url;
      }
    }
  }

  const manifest = {
    name,
    short_name: name.slice(0, 12),
    description: `Pedidos de ${name}`,
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: themeColor,
    background_color: bgColor,
    categories: ["food", "shopping"],
    icons: [
      { src: icon, sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: icon512, sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "no-store",
    },
  });
}
