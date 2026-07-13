import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { headers } from "next/headers";
import { v4 as uuidv4 } from "uuid";

interface MenuItem {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  available: boolean;
  image_url: string | null;
  station: "kitchen" | "bar";
  created_at: string;
}

function normalizeStation(value: unknown): "kitchen" | "bar" | null {
  return value === "kitchen" || value === "bar" ? value : null;
}

async function resolveTenantId(tenantSlug: string): Promise<string | null> {
  const rows = await sql`SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1`;
  return (rows[0] as { id: string } | undefined)?.id ?? null;
}

// GET /api/menu — list menu items for the tenant
export async function GET(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const { searchParams } = request.nextUrl;
  const onlyAvailable = searchParams.get("available") === "true";

  const tenantId = await resolveTenantId(tenantSlug);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const items = onlyAvailable
    ? await sql`
        SELECT id, name, description, price, category, emoji, available, image_url, station, created_at
        FROM menu_items
        WHERE tenant_id = ${tenantId} AND available = true
        ORDER BY category, name
      `
    : await sql`
        SELECT id, name, description, price, category, emoji, available, image_url, station, created_at
        FROM menu_items
        WHERE tenant_id = ${tenantId}
        ORDER BY category, name
      `;

  return NextResponse.json({ items });
}

// POST /api/menu — create a menu item (admin)
export async function POST(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const body = await request.json() as Partial<MenuItem>;
  const { name, description, price, category, emoji, available, image_url } = body;
  const station = normalizeStation(body.station) ?? "kitchen";

  if (!name || price === undefined) {
    return NextResponse.json({ error: "name and price are required" }, { status: 400 });
  }

  const tenantId = await resolveTenantId(tenantSlug);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const itemId = uuidv4();
  const rows = await sql`
    INSERT INTO menu_items (id, tenant_id, name, description, price, category, emoji, available, image_url, station)
    VALUES (${itemId}, ${tenantId}, ${name}, ${description ?? null}, ${price},
            ${category ?? "General"}, ${emoji ?? "🍔"}, ${available ?? true}, ${image_url ?? null}, ${station})
    RETURNING id, name, description, price, category, emoji, available, image_url, station, created_at
  `;

  return NextResponse.json({ item: rows[0] }, { status: 201 });
}

// PATCH /api/menu — update a menu item (admin)
export async function PATCH(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const body = await request.json() as Partial<MenuItem> & { id: string };
  const { id, name, description, price, category, emoji, available, image_url } = body;
  const station = normalizeStation(body.station);
  // image_url is nullable-on-purpose (removing a photo sends null) — unlike the
  // other fields, COALESCE-against-null would silently keep the old photo, so it
  // needs its own "was this key even sent?" check instead of a blanket COALESCE.
  const hasImageUrl = Object.prototype.hasOwnProperty.call(body, "image_url");

  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const tenantId = await resolveTenantId(tenantSlug);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const updated = hasImageUrl
    ? await sql`
        UPDATE menu_items
        SET
          name        = COALESCE(${name ?? null}, name),
          description = COALESCE(${description ?? null}, description),
          price       = COALESCE(${price ?? null}, price),
          category    = COALESCE(${category ?? null}, category),
          emoji       = COALESCE(${emoji ?? null}, emoji),
          available   = COALESCE(${available ?? null}, available),
          image_url   = ${image_url ?? null},
          station     = COALESCE(${station}, station)
        WHERE id = ${id} AND tenant_id = ${tenantId}
        RETURNING id, name, description, price, category, emoji, available, image_url, station
      `
    : await sql`
        UPDATE menu_items
        SET
          name        = COALESCE(${name ?? null}, name),
          description = COALESCE(${description ?? null}, description),
          price       = COALESCE(${price ?? null}, price),
          category    = COALESCE(${category ?? null}, category),
          emoji       = COALESCE(${emoji ?? null}, emoji),
          available   = COALESCE(${available ?? null}, available),
          station     = COALESCE(${station}, station)
        WHERE id = ${id} AND tenant_id = ${tenantId}
        RETURNING id, name, description, price, category, emoji, available, image_url, station
      `;

  if (!updated[0]) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  return NextResponse.json({ item: updated[0] });
}

// DELETE /api/menu?id=xxx — delete a menu item (admin)
export async function DELETE(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const { searchParams } = request.nextUrl;
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const tenantId = await resolveTenantId(tenantSlug);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  await sql`DELETE FROM menu_items WHERE id = ${id} AND tenant_id = ${tenantId}`;

  return NextResponse.json({ ok: true });
}
