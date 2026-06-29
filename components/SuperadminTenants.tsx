"use client";

import { useState } from "react";
import { Button, Card, Badge, EmptyState, fieldClass, useToast } from "@/components/ui";

export interface TenantRow {
  id: string;
  slug: string;
  name: string;
  enable_delivery: boolean;
  enable_dinein: boolean;
  created_at: string;
  user_count: number;
  menu_count: number;
  admin_id: string | null;
  admin_email: string | null;
}

export function SuperadminTenants({ tenants: initial }: { tenants: TenantRow[] }) {
  const [tenants, setTenants] = useState<TenantRow[]>(initial);

  if (tenants.length === 0) {
    return <EmptyState emoji="🏪" title="Aún no hay restaurantes registrados" />;
  }

  return (
    <div className="space-y-4">
      {tenants.map((t) => (
        <TenantCard key={t.id} tenant={t} onDeleted={() => setTenants((prev) => prev.filter((x) => x.id !== t.id))} />
      ))}
    </div>
  );
}

function TenantCard({ tenant, onDeleted }: { tenant: TenantRow; onDeleted: () => void }) {
  const [panel, setPanel] = useState<null | "password" | "delete">(null);
  const [password, setPassword] = useState("");
  const [confirmSlug, setConfirmSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  function toggle(p: "password" | "delete") {
    setPanel((cur) => (cur === p ? null : p));
    setPassword("");
    setConfirmSlug("");
  }

  async function resetPassword() {
    if (!tenant.admin_id) return;
    setBusy(true);
    try {
      const res = await fetch("/api/superadmin/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: tenant.admin_id, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo cambiar la contraseña");
      toast.success(`Contraseña actualizada para ${data.email ?? tenant.admin_email}`);
      setPassword("");
      setPanel(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTenant() {
    setBusy(true);
    try {
      const res = await fetch(`/api/superadmin/tenants?id=${encodeURIComponent(tenant.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo eliminar el restaurante");
      onDeleted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
      setBusy(false);
    }
  }

  const created = new Date(tenant.created_at).toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" });

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-bold">{tenant.name}</h3>
            <Badge>{tenant.slug}</Badge>
          </div>
          <p className="mt-1 text-xs text-muted">
            {tenant.admin_email ?? "Sin admin"} · {tenant.user_count} usuarios · {tenant.menu_count} productos
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tenant.enable_delivery && <Badge tone="primary">🛵 Delivery</Badge>}
            {tenant.enable_dinein && <Badge tone="info">🍽️ Salón</Badge>}
            <Badge>Desde {created}</Badge>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <Button size="sm" variant="outline" disabled={!tenant.admin_id} onClick={() => toggle("password")} title={tenant.admin_id ? undefined : "Sin usuario admin"}>
            🔑 Contraseña
          </Button>
          <Button size="sm" variant="danger" onClick={() => toggle("delete")}>🗑️ Eliminar</Button>
        </div>
      </div>

      {panel === "password" && tenant.admin_id && (
        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center">
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={`Nueva contraseña para ${tenant.admin_email}`} className={fieldClass} />
          <Button loading={busy} disabled={password.length < 8} onClick={resetPassword}>Guardar</Button>
        </div>
      )}

      {panel === "delete" && (
        <div className="mt-4 space-y-3 rounded-token border border-danger/40 bg-danger/5 p-4">
          <p className="text-sm text-danger">
            Esto elimina <span className="font-semibold">{tenant.name}</span> y <span className="font-semibold">todos</span> sus datos
            (usuarios, menú, pedidos, mesas, cuentas, pagos y arqueos). No se puede deshacer.
          </p>
          <p className="text-xs text-muted">
            Escribe <span className="font-mono font-semibold text-text">{tenant.slug}</span> para confirmar:
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input type="text" value={confirmSlug} onChange={(e) => setConfirmSlug(e.target.value)} placeholder={tenant.slug} className={fieldClass} />
            <Button variant="danger" loading={busy} disabled={confirmSlug !== tenant.slug} onClick={deleteTenant}>
              Eliminar definitivamente
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
