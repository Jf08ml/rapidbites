import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireStaff, requireAdmin, recalcCheckTotals } from "@/lib/restaurant";

// GET /api/checks?id=xxx  — one check with its rounds (orders) and lines
// GET /api/checks?status=open — list open checks for the tenant
// GET /api/checks?all=1 — full history (open + closed), most recent first
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id");
  const all = request.nextUrl.searchParams.get("all");

  if (id) {
    const { rows } = await pool.query(
      `SELECT c.id, c.table_id, c.status, c.guests, c.subtotal, c.tax, c.tip, c.total,
              c.opened_at, c.public_token, t.label AS table_label,
              COALESCE(
                (SELECT json_agg(json_build_object(
                          'id', oi.id, 'name', oi.name_snapshot, 'price', oi.price_snapshot,
                          'quantity', oi.quantity, 'emoji', oi.emoji, 'order_id', oi.order_id,
                          'order_status', o.status, 'created_at', oi.created_at
                        ) ORDER BY oi.created_at)
                 FROM orders o
                 JOIN order_items oi ON oi.order_id = o.id AND oi.status = 'active'
                 WHERE o.check_id = c.id),
                '[]') AS items
       FROM checks c
       JOIN tables t ON t.id = c.table_id
       WHERE c.id = $1 AND c.tenant_id = $2`,
      [id, ctx.tenantId]
    );
    if (!rows[0]) return NextResponse.json({ error: "Check not found" }, { status: 404 });
    return NextResponse.json({ check: rows[0] });
  }

  const { rows } = await pool.query(
    all
      ? `SELECT c.id, c.table_id, c.status, c.total, c.opened_at, c.closed_at, c.public_token, t.label AS table_label
         FROM checks c JOIN tables t ON t.id = c.table_id
         WHERE c.tenant_id = $1
         ORDER BY c.opened_at DESC
         LIMIT 100`
      : `SELECT c.id, c.table_id, c.status, c.total, c.opened_at, t.label AS table_label
         FROM checks c JOIN tables t ON t.id = c.table_id
         WHERE c.tenant_id = $1 AND c.status <> 'closed'
         ORDER BY c.opened_at`,
    [ctx.tenantId]
  );
  return NextResponse.json({ checks: rows });
}

// DELETE /api/checks?id=xxx — permanently delete one check (admin only).
// Cascades to its orders/order_items and payments. Frees the table if it was
// the table's active check. Used to clean up test data from the history view.
export async function DELETE(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const own = await client.query(
      `SELECT table_id, status FROM checks WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
      [id, ctx.tenantId]
    );
    if (!own.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Check not found" }, { status: 404 });
    }
    const { table_id: tableId, status } = own.rows[0] as { table_id: string; status: string };

    await client.query(`DELETE FROM checks WHERE id = $1`, [id]);

    // If this was the table's active check, free the table (mirrors the "close" action).
    if (status !== "closed") {
      await client.query(`UPDATE tables SET status = 'free' WHERE id = $1`, [tableId]);
    }

    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// POST /api/checks — open a check for a table (or return the existing open one)
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { tableId, guests } = (await request.json()) as { tableId?: string; guests?: number };
  if (!tableId) return NextResponse.json({ error: "tableId is required" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Table must belong to the tenant
    const t = await client.query(
      `SELECT id FROM tables WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
      [tableId, ctx.tenantId]
    );
    if (!t.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    // Reuse existing open check if any
    const existing = await client.query(
      `SELECT id FROM checks WHERE table_id = $1 AND status <> 'closed'`,
      [tableId]
    );
    if (existing.rows[0]) {
      await client.query("COMMIT");
      return NextResponse.json({ check: { id: existing.rows[0].id, reused: true } });
    }

    const res = await client.query(
      `INSERT INTO checks (tenant_id, table_id, waiter_id, guests)
       VALUES ($1, $2, $3, $4)
       RETURNING id, table_id, status, guests, subtotal, tax, tip, total, opened_at`,
      [ctx.tenantId, tableId, ctx.userId, guests ?? 1]
    );
    await client.query(`UPDATE tables SET status = 'occupied' WHERE id = $1`, [tableId]);
    await client.query("COMMIT");
    return NextResponse.json({ check: res.rows[0] }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// PATCH /api/checks — request_bill | close | set_tip
export async function PATCH(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, action, tip } = (await request.json()) as {
    id?: string;
    action?: "request_bill" | "close" | "set_tip";
    tip?: number;
  };
  if (!id || !action) return NextResponse.json({ error: "id and action required" }, { status: 400 });

  // Ownership check
  const own = await pool.query(`SELECT table_id FROM checks WHERE id = $1 AND tenant_id = $2`, [id, ctx.tenantId]);
  if (!own.rows[0]) return NextResponse.json({ error: "Check not found" }, { status: 404 });
  const tableId = own.rows[0].table_id as string;

  if (action === "request_bill") {
    await pool.query(`UPDATE checks SET status = 'bill_requested' WHERE id = $1`, [id]);
    await pool.query(`UPDATE tables SET status = 'bill_requested' WHERE id = $1`, [tableId]);
  } else if (action === "close") {
    await pool.query(`UPDATE checks SET status = 'closed', closed_at = now() WHERE id = $1`, [id]);
    await pool.query(`UPDATE tables SET status = 'free' WHERE id = $1`, [tableId]);
  } else if (action === "set_tip") {
    await pool.query(`UPDATE checks SET tip = $2 WHERE id = $1`, [id, Math.max(0, tip ?? 0)]);
    await recalcCheckTotals(id);
  } else {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
