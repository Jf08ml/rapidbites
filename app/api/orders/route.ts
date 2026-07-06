import { NextRequest, NextResponse } from "next/server";
import { sql, pool } from "@/lib/db";
import { headers } from "next/headers";
import { requireStaff, requireAdmin, recalcCheckTotals } from "@/lib/restaurant";

interface OrderItem {
  id: string;        // menu_item id
  name: string;
  price: number;
  quantity: number;
  emoji?: string;
}

// Aggregates active order_items back into the {id,name,price,quantity,emoji} shape
// the UI expects. Reused by every order-listing query.
const ITEMS_AGG = `
  COALESCE(
    json_agg(
      json_build_object(
        'id', oi.id, 'name', oi.name_snapshot, 'price', oi.price_snapshot,
        'quantity', oi.quantity, 'emoji', oi.emoji
      ) ORDER BY oi.created_at
    ) FILTER (WHERE oi.id IS NOT NULL),
    '[]'
  ) AS items`;

// GET /api/orders?status=pending&orderType=delivery — list orders for the tenant (staff only)
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const orderType = searchParams.get("orderType");

  const tenantId = ctx.tenantId;
  const params: unknown[] = [tenantId];
  let where = "o.tenant_id = $1";
  if (status) {
    params.push(status);
    where += ` AND o.status = $${params.length}`;
  }
  if (orderType) {
    params.push(orderType);
    where += ` AND o.order_type = $${params.length}`;
  }

  const { rows: orders } = await pool.query(
    `SELECT o.id, o.order_number, o.customer_name, o.customer_phone,
            o.customer_address, o.order_type, o.table_id, t.label AS table_label,
            o.total, o.status, o.created_at,
            ${ITEMS_AGG}
     FROM orders o
     LEFT JOIN order_items oi ON oi.order_id = o.id AND oi.status = 'active'
     LEFT JOIN tables t ON t.id = o.table_id
     WHERE ${where}
     GROUP BY o.id, t.label
     ORDER BY o.created_at DESC
     ${status ? "" : "LIMIT 100"}`,
    params
  );

  return NextResponse.json({ orders });
}

// DELETE /api/orders?id=xxx — permanently delete one order (admin only).
// Cascades to its order_items. Used to clean up test data from the history view.
export async function DELETE(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const { rows } = await pool.query(
    `DELETE FROM orders WHERE id = $1 AND tenant_id = $2 RETURNING id`,
    [id, ctx.tenantId]
  );
  if (!rows[0]) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  return NextResponse.json({ ok: true });
}

// POST /api/orders — create a new order and trigger push notification
export async function POST(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const body = await request.json();

  // ── Dine-in: add a round to an open check (staff only) ──────────────────────
  if (body.orderType === "dine_in") {
    return createDineInRound(body);
  }

  const { customerName, customerPhone, customerAddress, items } = body as {
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    items: OrderItem[];
  };

  if (!customerName || !customerPhone || !customerAddress || !items?.length) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const tenantRows = await sql`
    SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1
  `;
  if (!tenantRows[0]) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }
  const tenantId: string = (tenantRows[0] as { id: string }).id;

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Insert order + its lines atomically.
  const client = await pool.connect();
  let order: {
    id: string;
    order_number: number;
    total: number;
    status: string;
    created_at: string;
  };
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `INSERT INTO orders (tenant_id, customer_name, customer_phone, customer_address,
                           order_type, total, status)
       VALUES ($1, $2, $3, $4, 'delivery', $5, 'pending')
       RETURNING id, order_number, total, status, created_at`,
      [tenantId, customerName, customerPhone, customerAddress, total]
    );
    order = orderRes.rows[0];

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, emoji, station)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE((SELECT station FROM menu_items WHERE id = $2), 'kitchen'))`,
        [order.id, item.id ?? null, item.name, item.price, item.quantity, item.emoji ?? null]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Order creation failed:", err);
    return NextResponse.json({ error: "Could not create order" }, { status: 500 });
  } finally {
    client.release();
  }

  // Fire-and-forget push notification — don't fail the order if push fails
  const notifyUrl = new URL("/api/push/notify", request.nextUrl.origin);
  fetch(notifyUrl.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-slug": tenantSlug },
    body: JSON.stringify({
      tenantId,
      orderNumber: order.order_number,
      customerName,
      total,
    }),
  }).catch(() => {});

  return NextResponse.json({ order }, { status: 201 });
}

// Creates a dine-in round (an order tied to an open check) and sends it to the kitchen.
async function createDineInRound(body: {
  checkId?: string;
  items?: OrderItem[];
}): Promise<NextResponse> {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { checkId, items } = body;
  if (!checkId || !items?.length) {
    return NextResponse.json({ error: "checkId and items are required" }, { status: 400 });
  }

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // The check must be open and belong to this tenant.
    const chk = await client.query(
      `SELECT id, table_id FROM checks
       WHERE id = $1 AND tenant_id = $2 AND status <> 'closed' FOR UPDATE`,
      [checkId, ctx.tenantId]
    );
    if (!chk.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Open check not found" }, { status: 404 });
    }

    const orderRes = await client.query(
      `INSERT INTO orders (tenant_id, order_type, check_id, table_id, waiter_id, total, status)
       VALUES ($1, 'dine_in', $2, $3, $4, $5, 'in_kitchen')
       RETURNING id, order_number, total, status, created_at`,
      [ctx.tenantId, checkId, chk.rows[0].table_id, ctx.userId, total]
    );
    const order = orderRes.rows[0];

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, emoji, notes, station)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE((SELECT station FROM menu_items WHERE id = $2), 'kitchen'))`,
        [order.id, item.id ?? null, item.name, item.price, item.quantity, item.emoji ?? null, (item as { notes?: string }).notes ?? null]
      );
    }

    await recalcCheckTotals(checkId, client);
    await client.query("COMMIT");
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Dine-in round failed:", err);
    return NextResponse.json({ error: "Could not create round" }, { status: 500 });
  } finally {
    client.release();
  }
}

// Advances a single station's lines of a dine-in round (kitchen or bar) without
// touching the other station, then recomputes the round's overall status from all
// its active lines (served when every line is served, ready when none are pending).
async function advanceStationLines(body: {
  orderId?: string;
  station?: string;
  lineStatus?: string;
}): Promise<NextResponse> {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderId, station, lineStatus } = body;
  if (
    !orderId ||
    (station !== "kitchen" && station !== "bar") ||
    (lineStatus !== "ready" && lineStatus !== "served")
  ) {
    return NextResponse.json({ error: "Invalid station advance" }, { status: 400 });
  }
  const from = lineStatus === "ready" ? "pending" : "ready";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ord = await client.query(
      `SELECT id FROM orders WHERE id = $1 AND tenant_id = $2 AND order_type = 'dine_in' FOR UPDATE`,
      [orderId, ctx.tenantId]
    );
    if (!ord.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    await client.query(
      `UPDATE order_items SET prep_status = $2
       WHERE order_id = $1 AND station = $3 AND status = 'active' AND prep_status = $4`,
      [orderId, lineStatus, station, from]
    );

    // Keep orders.status coherent for the salón / mesa views.
    await client.query(
      `UPDATE orders SET status = (
         CASE
           WHEN NOT EXISTS (SELECT 1 FROM order_items
                            WHERE order_id = $1 AND status = 'active' AND prep_status <> 'served') THEN 'served'
           WHEN NOT EXISTS (SELECT 1 FROM order_items
                            WHERE order_id = $1 AND status = 'active' AND prep_status = 'pending') THEN 'ready'
           ELSE 'in_kitchen'
         END)
       WHERE id = $1`,
      [orderId]
    );

    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Station advance failed:", err);
    return NextResponse.json({ error: "Could not advance station" }, { status: 500 });
  } finally {
    client.release();
  }
}

// Confirms a customer's pending round (status 'awaiting_waiter'): optionally
// replaces its lines with the waiter's edited set, attaches it to the table's
// open check (creating one + occupying the table if needed), assigns the waiter,
// sends it to the kitchen/bar and recomputes the check total.
async function confirmPendingOrder(body: {
  orderId?: string;
  items?: OrderItem[];
}): Promise<NextResponse> {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderId, items } = body;
  if (!orderId) return NextResponse.json({ error: "orderId is required" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const ord = await client.query(
      `SELECT id, table_id FROM orders
       WHERE id = $1 AND tenant_id = $2 AND order_type = 'dine_in' AND status = 'awaiting_waiter'
       FOR UPDATE`,
      [orderId, ctx.tenantId]
    );
    if (!ord.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Pending order not found" }, { status: 404 });
    }
    const tableId = ord.rows[0].table_id as string;

    // Optional edit: replace the round's lines with the waiter's adjusted set.
    if (items) {
      if (items.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "La comanda no puede quedar vacía" }, { status: 400 });
      }
      await client.query(`DELETE FROM order_items WHERE order_id = $1`, [orderId]);
      for (const item of items) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, emoji, station)
           VALUES ($1, $2, $3, $4, $5, $6, COALESCE((SELECT station FROM menu_items WHERE id = $2), 'kitchen'))`,
          [orderId, item.id ?? null, item.name, item.price, item.quantity, item.emoji ?? null]
        );
      }
    }

    // Find or open the table's check, occupying the table on first round.
    let checkId: string | undefined = (
      await client.query(
        `SELECT id FROM checks WHERE table_id = $1 AND status <> 'closed' FOR UPDATE`,
        [tableId]
      )
    ).rows[0]?.id;
    if (!checkId) {
      checkId = (
        await client.query(
          `INSERT INTO checks (tenant_id, table_id, waiter_id) VALUES ($1, $2, $3) RETURNING id`,
          [ctx.tenantId, tableId, ctx.userId]
        )
      ).rows[0].id as string;
      await client.query(`UPDATE tables SET status = 'occupied' WHERE id = $1`, [tableId]);
    }

    const total = (
      await client.query(
        `SELECT COALESCE(SUM(price_snapshot::bigint * quantity), 0)::int AS total
         FROM order_items WHERE order_id = $1 AND status = 'active'`,
        [orderId]
      )
    ).rows[0].total as number;

    await client.query(
      `UPDATE orders SET status = 'in_kitchen', check_id = $2, waiter_id = $3, total = $4 WHERE id = $1`,
      [orderId, checkId, ctx.userId, total]
    );

    await recalcCheckTotals(checkId, client);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, checkId });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Confirm pending order failed:", err);
    return NextResponse.json({ error: "Could not confirm order" }, { status: 500 });
  } finally {
    client.release();
  }
}

// Rejects a customer's pending round — it never reaches the kitchen or the check.
async function rejectPendingOrder(body: { orderId?: string }): Promise<NextResponse> {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderId } = body;
  if (!orderId) return NextResponse.json({ error: "orderId is required" }, { status: 400 });

  const res = await sql`
    UPDATE orders SET status = 'cancelled'
    WHERE id = ${orderId} AND tenant_id = ${ctx.tenantId} AND status = 'awaiting_waiter'
    RETURNING id
  `;
  if (!res[0]) return NextResponse.json({ error: "Pending order not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// PATCH /api/orders — update order status, advance a station's lines, or
// confirm/reject a customer's pending round.
export async function PATCH(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const body = await request.json() as {
    orderId: string;
    status?: string;
    station?: string;
    lineStatus?: string;
    action?: string;
    items?: OrderItem[];
  };

  // Waiter confirmation flow for customer-placed rounds.
  if (body.action === "confirm") return confirmPendingOrder(body);
  if (body.action === "reject") return rejectPendingOrder(body);

  // Station line-advance (kitchen / bar KDS).
  if (body.station) {
    return advanceStationLines(body);
  }

  const { orderId, status } = body as { orderId: string; status: string };

  const validStatuses = [
    "pending", "preparing", "on_the_way", "delivered", // delivery
    "in_kitchen", "ready", "served", "cancelled",        // dine-in
  ];
  if (!orderId || !validStatuses.includes(status)) {
    return NextResponse.json({ error: "Invalid orderId or status" }, { status: 400 });
  }

  const tenantRows = await sql`
    SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1
  `;
  if (!tenantRows[0]) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }
  const tenantId: string = (tenantRows[0] as { id: string }).id;

  const updated = await sql`
    UPDATE orders
    SET status = ${status}
    WHERE id = ${orderId} AND tenant_id = ${tenantId}
    RETURNING id, order_number, status
  `;

  if (!updated[0]) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({ order: updated[0] });
}
