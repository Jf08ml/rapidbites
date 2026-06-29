import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireStaff } from "@/lib/restaurant";

// GET /api/payments?checkId=xxx — payments + paid/remaining summary for a check
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const checkId = request.nextUrl.searchParams.get("checkId");
  if (!checkId) return NextResponse.json({ error: "checkId is required" }, { status: 400 });

  const chk = await pool.query(
    `SELECT total, status FROM checks WHERE id = $1 AND tenant_id = $2`,
    [checkId, ctx.tenantId]
  );
  if (!chk.rows[0]) return NextResponse.json({ error: "Check not found" }, { status: 404 });

  const { rows: payments } = await pool.query(
    `SELECT id, method, amount, created_at FROM payments
     WHERE check_id = $1 ORDER BY created_at`,
    [checkId]
  );
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const total = chk.rows[0].total as number;

  return NextResponse.json({
    payments,
    total,
    paid,
    remaining: Math.max(0, total - paid),
    status: chk.rows[0].status,
  });
}

// POST /api/payments — record a payment for a check (supports split payments)
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { checkId, method, amount } = (await request.json()) as {
    checkId?: string;
    method?: string;
    amount?: number;
  };
  if (!checkId || !method || !amount || amount <= 0) {
    return NextResponse.json({ error: "checkId, method y amount (>0) requeridos" }, { status: 400 });
  }
  if (!["cash", "card", "transfer", "other"].includes(method)) {
    return NextResponse.json({ error: "Método inválido" }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const chk = await client.query(
      `SELECT id, table_id, total, status FROM checks
       WHERE id = $1 AND tenant_id = $2 AND status <> 'closed' FOR UPDATE`,
      [checkId, ctx.tenantId]
    );
    if (!chk.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Cuenta no encontrada o ya cerrada" }, { status: 404 });
    }

    // Link to the open cash session, if any.
    const session = await client.query(
      `SELECT id FROM cash_sessions WHERE tenant_id = $1 AND status = 'open' LIMIT 1`,
      [ctx.tenantId]
    );
    const sessionId = session.rows[0]?.id ?? null;

    await client.query(
      `INSERT INTO payments (tenant_id, check_id, cash_session_id, cashier_id, method, amount)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [ctx.tenantId, checkId, sessionId, ctx.userId, method, amount]
    );

    const paidRes = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::int AS paid FROM payments WHERE check_id = $1`,
      [checkId]
    );
    const paid: number = paidRes.rows[0].paid;
    const total: number = chk.rows[0].total;
    const fullyPaid = paid >= total;

    // Auto-close the check and free the table once fully paid.
    if (fullyPaid) {
      await client.query(`UPDATE checks SET status = 'closed', closed_at = now() WHERE id = $1`, [checkId]);
      await client.query(`UPDATE tables SET status = 'free' WHERE id = $1`, [chk.rows[0].table_id]);
    }

    await client.query("COMMIT");
    return NextResponse.json({
      paid,
      total,
      remaining: Math.max(0, total - paid),
      checkClosed: fullyPaid,
    }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Payment failed:", err);
    return NextResponse.json({ error: "No se pudo registrar el pago" }, { status: 500 });
  } finally {
    client.release();
  }
}
