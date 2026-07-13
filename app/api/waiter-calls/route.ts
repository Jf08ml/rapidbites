import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { pool, sql } from "@/lib/db";
import { requireStaff } from "@/lib/restaurant";
import { notifyTenant } from "@/lib/push";

// GET /api/waiter-calls — pending calls for the tenant (staff)
export async function GET() {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { rows } = await pool.query(
    `SELECT wc.id, wc.table_id, wc.type, wc.note, wc.created_at, t.label AS table_label
     FROM waiter_calls wc JOIN tables t ON t.id = wc.table_id
     WHERE wc.tenant_id = $1 AND wc.status = 'pending'
     ORDER BY wc.created_at`,
    [ctx.tenantId]
  );
  return NextResponse.json({ calls: rows });
}

// POST /api/waiter-calls — customer rings the waiter (public, used from the table QR page)
export async function POST(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

  const { tableId, type, note } = (await request.json()) as {
    tableId?: string;
    type?: string;
    note?: string;
  };
  if (!tableId) return NextResponse.json({ error: "tableId is required" }, { status: 400 });
  const callType = ["call", "bill", "other"].includes(type ?? "") ? type : "call";

  // Resolve tenant and verify the table belongs to it.
  const rows = await sql`
    SELECT t.tenant_id, t.label FROM tables t
    JOIN tenants te ON te.id = t.tenant_id
    WHERE t.id = ${tableId} AND te.slug = ${tenantSlug} LIMIT 1
  `;
  const table = rows[0] as { tenant_id: string; label: string } | undefined;
  if (!table) return NextResponse.json({ error: "Table not found" }, { status: 404 });

  // Avoid stacking duplicate pending calls of the same type for a table.
  const inserted = await pool.query(
    `INSERT INTO waiter_calls (tenant_id, table_id, type, note)
     SELECT $1, $2, $3, $4
     WHERE NOT EXISTS (
       SELECT 1 FROM waiter_calls
       WHERE table_id = $2 AND type = $3 AND status = 'pending'
     )
     RETURNING id`,
    [table.tenant_id, tableId, callType, note ?? null]
  );

  // Only notify when a call was actually created — a repeated tap that got
  // deduped above shouldn't spam pushes for something staff already saw.
  if (inserted.rows.length > 0) {
    notifyTenant(
      table.tenant_id,
      {
        title: callType === "bill" ? `${table.label} pide la cuenta` : `${table.label} llama al mesero`,
        body: callType === "bill" ? "Está lista para pagar" : "Necesita atención",
        url: "/admin/salon",
      },
      ["waiter", "cashier", "admin", "owner", "manager"]
    );
  }

  return NextResponse.json({ ok: true, created: inserted.rows.length > 0 }, { status: 201 });
}

// PATCH /api/waiter-calls — mark a call attended (staff)
export async function PATCH(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = (await request.json()) as { id?: string };
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  await pool.query(
    `UPDATE waiter_calls SET status = 'attended', attended_at = now()
     WHERE id = $1 AND tenant_id = $2`,
    [id, ctx.tenantId]
  );
  return NextResponse.json({ ok: true });
}
