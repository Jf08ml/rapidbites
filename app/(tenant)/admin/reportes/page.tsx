import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { canAccess } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card } from "@/components/ui";
import { formatMoney, formatDateTime } from "@/lib/currency";

export default async function AdminReportesPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  if (!canAccess(session.user.role, "/admin/reportes")) redirect("/admin");

  const tenant = await getTenant();
  if (!tenant) redirect("/admin/login");
  if (!tenant.enable_dinein) redirect("/admin");

  const money = (c: number) => formatMoney(c, tenant.currency);
  const dt = (iso: string | null) =>
    iso ? formatDateTime(iso, tenant.timezone, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

  const todayRows = await sql`
    SELECT
      COALESCE(SUM(amount), 0)                                  AS total,
      COALESCE(SUM(amount) FILTER (WHERE method = 'cash'), 0)     AS cash,
      COALESCE(SUM(amount) FILTER (WHERE method = 'card'), 0)     AS card,
      COALESCE(SUM(amount) FILTER (WHERE method = 'transfer'), 0) AS transfer,
      COUNT(DISTINCT check_id)                                  AS checks
    FROM payments
    WHERE tenant_id = ${tenant.id} AND created_at >= date_trunc('day', now())
  `;
  const today = todayRows[0] as Record<string, number>;

  const tips = (
    (await sql`
      SELECT COALESCE(SUM(tip), 0) AS tips FROM checks
      WHERE tenant_id = ${tenant.id} AND status = 'closed' AND closed_at >= date_trunc('day', now())
    `)[0] as { tips: number }
  ).tips;

  const topItems = (await sql`
    SELECT oi.name_snapshot AS name, SUM(oi.quantity)::int AS qty,
           SUM(oi.price_snapshot::bigint * oi.quantity)::int AS revenue
    FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.tenant_id = ${tenant.id} AND oi.status = 'active' AND o.created_at >= date_trunc('day', now())
    GROUP BY oi.name_snapshot ORDER BY qty DESC LIMIT 8
  `) as { name: string; qty: number; revenue: number }[];

  const sessions = (await sql`
    SELECT s.id, s.opened_at, s.closed_at, s.status, s.opening_float,
           s.expected_cash, s.counted_cash, s.difference, u.email AS cashier_email,
           COALESCE((SELECT SUM(amount) FROM payments WHERE cash_session_id = s.id), 0) AS total_collected,
           COALESCE((SELECT SUM(amount) FILTER (WHERE method = 'cash')     FROM payments WHERE cash_session_id = s.id), 0) AS cash,
           COALESCE((SELECT SUM(amount) FILTER (WHERE method = 'card')     FROM payments WHERE cash_session_id = s.id), 0) AS card,
           COALESCE((SELECT SUM(amount) FILTER (WHERE method = 'transfer') FROM payments WHERE cash_session_id = s.id), 0) AS transfer,
           COALESCE((SELECT COUNT(DISTINCT check_id) FROM payments WHERE cash_session_id = s.id), 0) AS checks
    FROM cash_sessions s LEFT JOIN users u ON u.id = s.cashier_id
    WHERE s.tenant_id = ${tenant.id} ORDER BY s.opened_at DESC LIMIT 30
  `) as Array<Record<string, number | string | null>>;

  return (
    <AdminShell
      tenantName={tenant.name}
      logoUrl={tenant.logo_url}
      role={session.user.role}
      email={session.user.email ?? ""}
      caps={{ delivery: tenant.enable_delivery, dinein: tenant.enable_dinein, bar: tenant.enable_bar }}
      allowToggle={tenant.allow_theme_toggle}
      title="Reportes de ventas"
    >
      <div className="space-y-8">
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Hoy</h2>
          <Card className="p-5">
            <p className="text-sm text-muted">Ventas del día</p>
            <p className="text-4xl font-extrabold text-primary">{money(today.total)}</p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm sm:grid-cols-5">
              <Stat label="Efectivo" value={money(today.cash)} />
              <Stat label="Tarjeta" value={money(today.card)} />
              <Stat label="Transfer." value={money(today.transfer)} />
              <Stat label="Cuentas" value={String(today.checks)} />
              <Stat label="Propinas" value={money(tips)} />
            </div>
          </Card>

          {topItems.length > 0 && (
            <Card className="mt-4 p-5">
              <p className="mb-3 text-sm font-semibold">Más vendidos hoy</p>
              <div className="space-y-2">
                {topItems.map((it) => (
                  <div key={it.name} className="flex justify-between text-sm">
                    <span className="text-muted">{it.qty}× {it.name}</span>
                    <span className="text-muted">{money(it.revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Turnos (cajas)</h2>
          {sessions.length === 0 ? (
            <p className="text-sm text-muted">Aún no hay turnos registrados.</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => (
                <Card key={String(s.id)}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">{dt(s.opened_at as string)}</p>
                      <p className="text-xs text-muted">
                        {s.cashier_email ?? "—"} · {s.status === "open" ? "Abierta" : `Cerró ${dt(s.closed_at as string)}`}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-primary">{money(s.total_collected as number)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                    <Stat label="Efectivo" value={money(s.cash as number)} small />
                    <Stat label="Tarjeta" value={money(s.card as number)} small />
                    <Stat label="Transfer." value={money(s.transfer as number)} small />
                    <Stat label="Cuentas" value={String(s.checks)} small />
                  </div>
                  {s.status === "closed" && (
                    <div className="mt-3 flex justify-between border-t border-border pt-2 text-xs">
                      <span className="text-muted">Arqueo — esperado {money(s.expected_cash as number)} · contado {money(s.counted_cash as number)}</span>
                      <span className={Number(s.difference) === 0 ? "text-success" : Number(s.difference) > 0 ? "text-info" : "text-danger"}>
                        {Number(s.difference) > 0 ? "+" : ""}{money(s.difference as number)}
                      </span>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className={`rounded-token bg-surface-2 ${small ? "p-2" : "p-3"}`}>
      <p className={`font-bold ${small ? "text-sm" : "text-lg"}`}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
