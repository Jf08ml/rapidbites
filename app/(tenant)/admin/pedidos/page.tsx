import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { OrdersBoard } from "@/components/OrdersBoard";
import { AdminShell } from "@/components/admin/AdminShell";

export default async function AdminPedidosPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");

  const rows = await sql`
    SELECT o.id, o.order_number, o.customer_name, o.customer_phone,
           o.customer_address, o.total, o.status, o.created_at,
           COALESCE(
             (SELECT json_agg(
                       json_build_object(
                         'id', oi.id, 'name', oi.name_snapshot, 'price', oi.price_snapshot,
                         'quantity', oi.quantity, 'emoji', oi.emoji
                       ) ORDER BY oi.created_at)
              FROM order_items oi
              WHERE oi.order_id = o.id AND oi.status = 'active'),
             '[]'
           ) AS items
    FROM orders o
    WHERE o.tenant_id = ${tenant.id}
      AND o.order_type = 'delivery'
      AND o.status != 'delivered'
    ORDER BY o.created_at DESC
    LIMIT 50
  `;

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Pedidos a domicilio"
    >
      <OrdersBoard initialOrders={rows as Order[]} currency={tenant.currency} timezone={tenant.timezone} />
    </AdminShell>
  );
}

export interface Order {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  items: Array<{ id: string; name: string; price: number; quantity: number; emoji?: string }>;
  total: number;
  status: "pending" | "preparing" | "on_the_way" | "delivered";
  created_at: string;
}
