import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import Link from "next/link";
import { PushSubscriber } from "@/components/PushSubscriber";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, StatCard } from "@/components/ui";
import { canAccess } from "@/lib/roles";

export default async function AdminDashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");

  const money = (c: number) => `${tenant.currency === "USD" ? "$" : "$"}${(Number(c) / 100).toFixed(2)}`;

  const statsRows = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
      COUNT(*) FILTER (WHERE status = 'preparing') AS preparing,
      COUNT(*) FILTER (WHERE status = 'on_the_way') AS on_the_way,
      COUNT(*) FILTER (WHERE created_at >= now() - interval '24 hours') AS today,
      COALESCE(SUM(total) FILTER (WHERE created_at >= now() - interval '24 hours'), 0) AS today_revenue
    FROM orders
    WHERE tenant_id = ${tenant.id}
  `;
  const stats = statsRows[0] as Record<string, string>;
  const menuCount = (await sql`SELECT COUNT(*) AS count FROM menu_items WHERE tenant_id = ${tenant.id}`)[0] as { count: string };

  const quick = [
    { href: "/admin/salon", emoji: "🛎️", title: "Salón", desc: "Mesas, cuentas y comandas", show: tenant.enable_dinein },
    { href: "/admin/cocina", emoji: "🍳", title: "Cocina (KDS)", desc: "Comandas activas", show: tenant.enable_dinein },
    { href: "/admin/barra", emoji: "🍹", title: "La Barra", desc: "Bebidas por preparar", show: tenant.enable_dinein && tenant.enable_bar },
    { href: "/admin/caja", emoji: "💵", title: "Caja", desc: "Cobrar y arqueo", show: tenant.enable_dinein },
    { href: "/admin/pedidos", emoji: "📋", title: "Pedidos a domicilio", desc: "Gestión en tiempo real", show: tenant.enable_delivery },
    { href: "/admin/carta", emoji: "🍽️", title: "Carta / Menú", desc: `${menuCount.count} productos`, show: true },
    { href: "/admin/configuracion", emoji: "🎨", title: "Apariencia y marca", desc: "Logo, colores, PWA", show: true },
    { href: "/admin/usuarios", emoji: "👥", title: "Usuarios y roles", desc: "Tu equipo", show: true },
  ].filter((l) => l.show && canAccess(session.user.role, l.href));

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Inicio"
    >
      <PushSubscriber />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Pendientes" value={stats.pending} tone="warning" icon="🕗" />
        <StatCard label="Preparando" value={stats.preparing} tone="info" icon="👨‍🍳" />
        <StatCard label="En camino" value={stats.on_the_way} tone="primary" icon="🛵" />
        <StatCard label="Hoy" value={stats.today} tone="success" icon="📦" />
      </div>

      <Card className="mt-4 flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">Ingresos hoy</p>
          <p className="mt-1 text-4xl font-extrabold text-primary">{money(Number(stats.today_revenue))}</p>
        </div>
        <span className="text-4xl opacity-80">💰</span>
      </Card>

      {/* Quick access */}
      <h2 className="mb-3 mt-8 text-xs font-semibold uppercase tracking-widest text-muted">Accesos rápidos</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {quick.map((l) => (
          <Link key={l.href} href={l.href}>
            <Card className="flex items-center gap-3 transition-colors hover:border-primary">
              <span className="text-2xl">{l.emoji}</span>
              <div className="min-w-0">
                <p className="font-semibold text-text">{l.title}</p>
                <p className="truncate text-xs text-muted">{l.desc}</p>
              </div>
              <span className="ml-auto text-muted">→</span>
            </Card>
          </Link>
        ))}
      </div>
    </AdminShell>
  );
}
