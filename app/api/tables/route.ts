import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { requireStaff } from "@/lib/restaurant";

// GET /api/tables — list tables with their open check + pending waiter calls
export async function GET() {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { rows } = await pool.query(
    `SELECT t.id, t.label, t.zone, t.capacity, t.status, t.qr_token, t.pos_x, t.pos_y,
            c.id AS check_id, c.total AS check_total, c.opened_at AS check_opened_at,
            COALESCE(wc.pending_calls, 0) AS pending_calls
     FROM tables t
     LEFT JOIN checks c ON c.table_id = t.id AND c.status <> 'closed'
     LEFT JOIN (
       SELECT table_id, COUNT(*)::int AS pending_calls
       FROM waiter_calls WHERE status = 'pending' GROUP BY table_id
     ) wc ON wc.table_id = t.id
     WHERE t.tenant_id = $1
     ORDER BY t.zone, t.label`,
    [ctx.tenantId]
  );

  return NextResponse.json({ tables: rows });
}

// POST /api/tables — create a table
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { label, zone, capacity } = (await request.json()) as {
    label?: string;
    zone?: string;
    capacity?: number;
  };
  if (!label?.trim()) {
    return NextResponse.json({ error: "label is required" }, { status: 400 });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO tables (tenant_id, label, zone, capacity, qr_token)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, label, zone, capacity, status, qr_token`,
      [ctx.tenantId, label.trim(), zone?.trim() || "General", capacity ?? 4, randomUUID()]
    );
    return NextResponse.json({ table: rows[0] }, { status: 201 });
  } catch (err) {
    // Unique (tenant_id, label) violation
    if ((err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Ya existe una mesa con ese nombre" }, { status: 409 });
    }
    throw err;
  }
}

// PATCH /api/tables — update a table (status / label / zone / capacity)
export async function PATCH(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json()) as {
    id?: string;
    status?: string;
    label?: string;
    zone?: string;
    capacity?: number;
    pos_x?: number | null;
    pos_y?: number | null;
  };
  const { id, status, label, zone, capacity } = body;
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  if (status && !["free", "occupied", "bill_requested", "cleaning"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  // Dynamic SET: only update provided fields. pos_x/pos_y may be explicitly null
  // (to remove a table from the floor plan), so they key on presence, not value.
  const sets: string[] = [];
  const vals: unknown[] = [id, ctx.tenantId];
  const add = (col: string, val: unknown) => {
    vals.push(val);
    sets.push(`${col} = $${vals.length}`);
  };
  if (status != null) add("status", status);
  if (label != null) add("label", label);
  if (zone != null) add("zone", zone);
  if (capacity != null) add("capacity", capacity);
  if ("pos_x" in body) add("pos_x", body.pos_x ?? null);
  if ("pos_y" in body) add("pos_y", body.pos_y ?? null);

  if (sets.length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const { rows } = await pool.query(
    `UPDATE tables SET ${sets.join(", ")} WHERE id = $1 AND tenant_id = $2
     RETURNING id, label, zone, capacity, status, qr_token, pos_x, pos_y`,
    vals
  );
  if (!rows[0]) return NextResponse.json({ error: "Table not found" }, { status: 404 });

  return NextResponse.json({ table: rows[0] });
}

// DELETE /api/tables?id=xxx
export async function DELETE(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  await pool.query(`DELETE FROM tables WHERE id = $1 AND tenant_id = $2`, [id, ctx.tenantId]);
  return NextResponse.json({ ok: true });
}
