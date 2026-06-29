import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireSuperadmin } from "@/lib/restaurant";
import { redis, PUSH_SUBS_KEY } from "@/lib/redis";

// DELETE /api/superadmin/tenants?id=<tenantId> — delete a restaurant and all of
// its data. Every tenant-scoped table has ON DELETE CASCADE on tenant_id
// (menu_items, orders→order_items, users→accounts/sessions, tables, checks,
// waiter_calls, cash_sessions, payments), so a single DELETE cascades the lot.
// Redis push subscriptions live outside Postgres and are cleaned best-effort.
export async function DELETE(request: NextRequest) {
  const sa = await requireSuperadmin();
  if (!sa) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });

  const { rows } = await pool.query(`DELETE FROM tenants WHERE id = $1 RETURNING slug`, [id]);
  if (!rows[0]) return NextResponse.json({ error: "Restaurante no encontrado" }, { status: 404 });

  // Best-effort: a Redis hiccup must not undo the (already committed) DB deletion.
  try {
    await redis.del(PUSH_SUBS_KEY(id));
  } catch {
    // ignore
  }

  return NextResponse.json({ ok: true, slug: rows[0].slug });
}
