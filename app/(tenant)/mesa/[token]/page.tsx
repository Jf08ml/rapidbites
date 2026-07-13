import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { MesaClient } from "@/components/MesaClient";

export interface MesaMenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  image_url: string | null;
}

export default async function MesaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const tenant = await getTenant();
  if (!tenant || !tenant.enable_dinein) notFound();

  const tableRows = await sql`
    SELECT id, label FROM tables
    WHERE qr_token = ${token} AND tenant_id = ${tenant.id}
    LIMIT 1
  `;
  const table = tableRows[0] as { id: string; label: string } | undefined;
  if (!table) notFound();

  const menu = await sql`
    SELECT id, name, description, price, category, emoji, image_url
    FROM menu_items
    WHERE tenant_id = ${tenant.id} AND available = true
    ORDER BY category, name
  `;

  // Waiters the customer can pick as "who is attending me" (named ones only).
  const waiters = await sql`
    SELECT id, name FROM users
    WHERE tenant_id = ${tenant.id} AND role = 'waiter' AND name IS NOT NULL AND name <> ''
    ORDER BY name
  `;

  return (
    <MesaClient
      token={token}
      tenantName={tenant.name}
      tableId={table.id}
      tableLabel={table.label}
      menu={menu as MesaMenuItem[]}
      waiters={waiters as Waiter[]}
      currency={tenant.currency}
    />
  );
}

export interface Waiter {
  id: string;
  name: string;
}
