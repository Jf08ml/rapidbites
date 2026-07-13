import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { pool, sql } from "@/lib/db";
import { getMesaData } from "@/lib/queries";
import { notifyTenant } from "@/lib/push";

interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  emoji?: string;
  notes?: string;
}

// Resolves the table + tenant from the public QR token, scoped to the current
// subdomain's tenant. Returns null when the token / tenant is invalid or dine-in
// is disabled for the tenant.
async function resolveTable(token: string) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) return null;

  const rows = await sql`
    SELECT t.id AS table_id, t.label, t.tenant_id
    FROM tables t
    JOIN tenants te ON te.id = t.tenant_id
    WHERE t.qr_token = ${token} AND te.slug = ${tenantSlug} AND te.enable_dinein = true
    LIMIT 1
  `;
  return (rows[0] as { table_id: string; label: string; tenant_id: string } | undefined) ?? null;
}

// GET /api/mesa/[token] — table info + running check + rounds awaiting the waiter
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

  const data = await getMesaData(token, tenantSlug);
  if (!data) return NextResponse.json({ error: "Mesa no encontrada" }, { status: 404 });
  return NextResponse.json(data);
}

// POST /api/mesa/[token] — customer places an order (a round on the table's check)
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const table = await resolveTable(token);
  if (!table) return NextResponse.json({ error: "Mesa no encontrada" }, { status: 404 });

  const { items, requestedWaiterId } = (await req.json()) as {
    items?: OrderItem[];
    requestedWaiterId?: string | null;
  };
  if (!items?.length) return NextResponse.json({ error: "No hay productos" }, { status: 400 });

  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);

  // The order goes to the waiter (NOT straight to the kitchen). It has no check
  // yet — the waiter opens/attaches it on confirmation. The requested waiter is
  // honored only if they really are a waiter of this tenant (else → fallback,
  // any waiter can pick it up).
  let waiterId: string | null = null;
  if (requestedWaiterId) {
    const w = await sql`
      SELECT id FROM users
      WHERE id = ${requestedWaiterId} AND tenant_id = ${table.tenant_id} AND role = 'waiter'
      LIMIT 1
    `;
    waiterId = (w[0] as { id: string } | undefined)?.id ?? null;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const order = (
      await client.query(
        `INSERT INTO orders (tenant_id, order_type, table_id, requested_waiter_id, total, status)
         VALUES ($1, 'dine_in', $2, $3, $4, 'awaiting_waiter') RETURNING id`,
        [table.tenant_id, table.table_id, waiterId, total]
      )
    ).rows[0];

    for (const it of items) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, emoji, notes, station)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE((SELECT station FROM menu_items WHERE id = $2), 'kitchen'))`,
        [order.id, it.id ?? null, it.name, it.price, it.quantity, it.emoji ?? null, it.notes ?? null]
      );
    }

    await client.query("COMMIT");

    notifyTenant(
      table.tenant_id,
      { title: `${table.label} hizo un pedido`, body: "Esperando confirmación", url: "/admin/salon" },
      ["waiter", "admin", "owner", "manager"]
    );

    return NextResponse.json({ ok: true, orderId: order.id }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Customer order failed:", err);
    return NextResponse.json({ error: "No se pudo enviar el pedido" }, { status: 500 });
  } finally {
    client.release();
  }
}
