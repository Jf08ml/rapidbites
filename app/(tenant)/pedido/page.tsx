// /pedido — carta pública del restaurante + carrito (el checkout ocurre dentro
// del CartDrawer). La raíz "/" muestra la página de bienvenida.
import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { TenantMenu } from "@/components/TenantMenu";

export default async function PedidoPage() {
  const tenant = await getTenant();
  if (!tenant) notFound();

  const items = await sql`
    SELECT id, name, description, price, category, emoji, image_url
    FROM menu_items
    WHERE tenant_id = ${tenant.id} AND available = true
    ORDER BY category, name
  `;

  return <TenantMenu tenant={tenant} items={items as MenuItem[]} />;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  image_url: string | null;
}
