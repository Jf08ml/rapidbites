import { pool } from "@/lib/db";

// Floor state for the salon view: tables (with open check + pending calls), the
// list of pending waiter calls, and customer orders awaiting waiter confirmation.
export async function getSalonData(tenantId: string) {
  const [tables, calls, pending] = await Promise.all([
    pool.query(
      `SELECT t.id, t.label, t.zone, t.capacity, t.status, t.qr_token, t.pos_x, t.pos_y,
              c.id AS check_id, c.total AS check_total,
              COALESCE(wc.pending_calls, 0) AS pending_calls
       FROM tables t
       LEFT JOIN checks c ON c.table_id = t.id AND c.status <> 'closed'
       LEFT JOIN (
         SELECT table_id, COUNT(*)::int AS pending_calls
         FROM waiter_calls WHERE status = 'pending' GROUP BY table_id
       ) wc ON wc.table_id = t.id
       WHERE t.tenant_id = $1
       ORDER BY t.zone, t.label`,
      [tenantId]
    ),
    pool.query(
      `SELECT wc.id, wc.table_id, wc.type, wc.note, wc.created_at, t.label AS table_label
       FROM waiter_calls wc JOIN tables t ON t.id = wc.table_id
       WHERE wc.tenant_id = $1 AND wc.status = 'pending'
       ORDER BY wc.created_at`,
      [tenantId]
    ),
    // Customer orders placed from the QR, waiting for a waiter to confirm them.
    pool.query(
      `SELECT o.id, o.order_number, o.table_id, t.label AS table_label,
              o.requested_waiter_id, u.name AS requested_waiter_name, o.created_at,
              COALESCE((SELECT SUM(oi.price_snapshot::bigint * oi.quantity)
                        FROM order_items oi WHERE oi.order_id = o.id AND oi.status = 'active'), 0)::int AS total,
              COALESCE(
                (SELECT json_agg(json_build_object('id', oi.id, 'menu_item_id', oi.menu_item_id,
                         'name', oi.name_snapshot, 'price', oi.price_snapshot,
                         'quantity', oi.quantity, 'emoji', oi.emoji) ORDER BY oi.created_at)
                 FROM order_items oi WHERE oi.order_id = o.id AND oi.status = 'active'),
                '[]') AS items
       FROM orders o
       JOIN tables t ON t.id = o.table_id
       LEFT JOIN users u ON u.id = o.requested_waiter_id
       WHERE o.tenant_id = $1 AND o.order_type = 'dine_in' AND o.status = 'awaiting_waiter'
       ORDER BY o.created_at`,
      [tenantId]
    ),
  ]);
  return { tables: tables.rows, calls: calls.rows, pending: pending.rows };
}

// Active tickets for a station ('kitchen' | 'bar'): dine-in rounds that still have
// non-served lines for that station. The ticket status is derived per station from
// its own lines, so kitchen and bar advance independently.
export async function getStationTickets(tenantId: string, station: "kitchen" | "bar") {
  const { rows } = await pool.query(
    `SELECT o.id, o.order_number, o.created_at, t.label AS table_label,
            CASE WHEN bool_or(oi.prep_status = 'pending') THEN 'in_kitchen' ELSE 'ready' END AS status,
            json_agg(json_build_object('id', oi.id, 'name', oi.name_snapshot,
                     'quantity', oi.quantity, 'emoji', oi.emoji,
                     'prep_status', oi.prep_status) ORDER BY oi.created_at) AS items
     FROM orders o
     JOIN order_items oi
       ON oi.order_id = o.id AND oi.status = 'active'
      AND oi.station = $2 AND oi.prep_status <> 'served'
     LEFT JOIN tables t ON t.id = o.table_id
     WHERE o.tenant_id = $1 AND o.order_type = 'dine_in'
       AND o.status IN ('in_kitchen','ready')
     GROUP BY o.id, t.label
     ORDER BY o.created_at`,
    [tenantId, station]
  );
  return rows;
}

// Active kitchen tickets (kept for the cocina stream).
export function getKitchenTickets(tenantId: string) {
  return getStationTickets(tenantId, "kitchen");
}

// Recent notifications for the admin bell, scoped to the tenant and filtered to
// whatever roles the notification targeted (NULL roles = broadcast to everyone).
// unreadCount is a separate, unlimited query so the badge stays accurate even
// past the page of items actually fetched.
export async function getNotifications(tenantId: string, role: string, userId: string) {
  const [items, unread] = await Promise.all([
    pool.query(
      `SELECT id, title, body, url, created_at
       FROM notifications
       WHERE tenant_id = $1 AND (roles IS NULL OR $2 = ANY(roles))
       ORDER BY created_at DESC
       LIMIT 30`,
      [tenantId, role]
    ),
    pool.query(
      `SELECT COUNT(*)::int AS unread_count
       FROM notifications
       WHERE tenant_id = $1 AND (roles IS NULL OR $2 = ANY(roles))
         AND created_at > (SELECT notifications_read_at FROM users WHERE id = $3)`,
      [tenantId, role, userId]
    ),
  ]);
  return { items: items.rows, unreadCount: unread.rows[0].unread_count as number };
}

// Public view of a table's running check, keyed by the QR token (scoped to slug).
export async function getMesaData(token: string, tenantSlug: string) {
  const t = await pool.query(
    `SELECT t.id, t.label FROM tables t
     JOIN tenants te ON te.id = t.tenant_id
     WHERE t.qr_token = $1 AND te.slug = $2 AND te.enable_dinein = true LIMIT 1`,
    [token, tenantSlug]
  );
  if (!t.rows[0]) return null;
  const table = t.rows[0];

  const [checkRes, pendingRes] = await Promise.all([
    pool.query(
      `SELECT c.id, c.status, c.subtotal, c.tax, c.tip, c.total,
              COALESCE(
                (SELECT json_agg(json_build_object('id', oi.id, 'name', oi.name_snapshot,
                         'price', oi.price_snapshot, 'quantity', oi.quantity, 'emoji', oi.emoji,
                         'order_status', o.status) ORDER BY oi.created_at)
                 FROM orders o JOIN order_items oi ON oi.order_id = o.id AND oi.status = 'active'
                 WHERE o.check_id = c.id),
                '[]') AS items
       FROM checks c WHERE c.table_id = $1 AND c.status <> 'closed' LIMIT 1`,
      [table.id]
    ),
    // Customer rounds still waiting for the waiter to confirm them.
    pool.query(
      `SELECT o.id, o.created_at,
              COALESCE(
                (SELECT json_agg(json_build_object('id', oi.id, 'name', oi.name_snapshot,
                         'price', oi.price_snapshot, 'quantity', oi.quantity, 'emoji', oi.emoji)
                         ORDER BY oi.created_at)
                 FROM order_items oi WHERE oi.order_id = o.id AND oi.status = 'active'),
                '[]') AS items
       FROM orders o
       WHERE o.table_id = $1 AND o.order_type = 'dine_in' AND o.status = 'awaiting_waiter'
       ORDER BY o.created_at`,
      [table.id]
    ),
  ]);
  return {
    table: { id: table.id, label: table.label },
    check: checkRes.rows[0] ?? null,
    pending: pendingRes.rows,
  };
}
