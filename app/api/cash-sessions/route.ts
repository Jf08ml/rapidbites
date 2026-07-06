import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireStaff } from "@/lib/restaurant";

// Live totals for an open session: cash collected + breakdown by method.
const SESSION_TOTALS = `
  (SELECT COALESCE(SUM(amount) FILTER (WHERE method = 'cash'), 0)::int FROM payments WHERE cash_session_id = s.id) AS cash_collected,
  (SELECT COALESCE(SUM(amount), 0)::int FROM payments WHERE cash_session_id = s.id) AS total_collected,
  (SELECT COUNT(*)::int FROM payments WHERE cash_session_id = s.id) AS payment_count`;

// GET /api/cash-sessions — the tenant's open session (or null) with live totals
export async function GET() {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { rows } = await pool.query(
    `SELECT s.id, s.opening_float, s.opened_at, s.cashier_id, ${SESSION_TOTALS}
     FROM cash_sessions s
     WHERE s.tenant_id = $1 AND s.status = 'open'
     LIMIT 1`,
    [ctx.tenantId]
  );
  return NextResponse.json({ session: rows[0] ?? null });
}

// POST /api/cash-sessions — open a cash session
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { openingFloat } = (await request.json()) as { openingFloat?: number };

  try {
    const { rows } = await pool.query(
      `INSERT INTO cash_sessions (tenant_id, cashier_id, opening_float)
       VALUES ($1, $2, $3)
       RETURNING id, opening_float, opened_at`,
      [ctx.tenantId, ctx.userId, Math.max(0, openingFloat ?? 0)]
    );
    return NextResponse.json({ session: rows[0] }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Ya hay una caja abierta" }, { status: 409 });
    }
    throw err;
  }
}

// PATCH /api/cash-sessions — close the session (arqueo)
export async function PATCH(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, countedCash, notes } = (await request.json()) as {
    id?: string;
    countedCash?: number;
    notes?: string;
  };
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const { rows } = await pool.query(
    `UPDATE cash_sessions s SET
       status = 'closed',
       closed_at = now(),
       counted_cash = $3::int,
       notes = $4,
       expected_cash = sub.expected,
       difference = $3::int - sub.expected
     FROM (
       SELECT (cs.opening_float
              + COALESCE((SELECT SUM(amount) FROM payments WHERE cash_session_id = cs.id AND method = 'cash'), 0))::int
              AS expected
       FROM cash_sessions cs WHERE cs.id = $1
     ) sub
     WHERE s.id = $1 AND s.tenant_id = $2 AND s.status = 'open'
     RETURNING s.id, s.opening_float, s.expected_cash, s.counted_cash, s.difference, s.closed_at`,
    [id, ctx.tenantId, Math.max(0, countedCash ?? 0), notes ?? null]
  );
  if (!rows[0]) return NextResponse.json({ error: "Open session not found" }, { status: 404 });

  return NextResponse.json({ session: rows[0] });
}
