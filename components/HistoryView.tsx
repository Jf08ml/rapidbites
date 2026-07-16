"use client";

import { useEffect, useState } from "react";
import { Tabs, Card, Badge, EmptyState, Skeleton, Dialog, Button, useToast, type Tone } from "@/components/ui";
import { ReceiptShare } from "@/components/ReceiptShare";
import { formatMoney, formatDateTime } from "@/lib/currency";

interface OrderRow {
  id: string;
  order_number: number;
  customer_name: string | null;
  total: number;
  status: string;
  created_at: string;
}

interface CheckRow {
  id: string;
  table_label: string;
  status: string;
  total: number;
  opened_at: string;
  closed_at: string | null;
  public_token: string;
}

type DeleteTarget = { kind: "pedido" | "cuenta"; id: string; label: string };

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  preparing: "Preparando",
  on_the_way: "En camino",
  delivered: "Entregado",
  cancelled: "Cancelado",
};
const ORDER_STATUS_TONE: Record<string, Tone> = {
  pending: "warning",
  preparing: "info",
  on_the_way: "primary",
  delivered: "success",
  cancelled: "danger",
};

const CHECK_STATUS_LABELS: Record<string, string> = {
  open: "Abierta",
  bill_requested: "Cuenta pedida",
  closed: "Cerrada",
};
const CHECK_STATUS_TONE: Record<string, Tone> = {
  open: "primary",
  bill_requested: "warning",
  closed: "success",
};

export function HistoryView({ currency, timezone, tenantName }: { currency: string; timezone: string; tenantName: string }) {
  const [tab, setTab] = useState<"pedidos" | "cuentas">("pedidos");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [checks, setChecks] = useState<CheckRow[] | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const [sharing, setSharing] = useState<CheckRow | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const dt = (iso: string) =>
    formatDateTime(iso, timezone, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  useEffect(() => {
    fetch("/api/orders?orderType=delivery").then((r) => r.json()).then((d) => setOrders(d.orders ?? []));
    fetch("/api/checks?all=1").then((r) => r.json()).then((d) => setChecks(d.checks ?? []));
  }, []);

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const url = deleting.kind === "pedido" ? `/api/orders?id=${deleting.id}` : `/api/checks?id=${deleting.id}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo eliminar");
      if (deleting.kind === "pedido") setOrders((prev) => prev?.filter((o) => o.id !== deleting.id) ?? null);
      else setChecks((prev) => prev?.filter((c) => c.id !== deleting.id) ?? null);
      toast.success("Eliminado");
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "pedidos", label: "Pedidos", badge: orders?.length },
          { value: "cuentas", label: "Cuentas", badge: checks?.length },
        ]}
      />

      <div className="mt-6 space-y-3">
        {tab === "pedidos" &&
          (orders === null ? (
            <Skeleton className="h-40" />
          ) : orders.length === 0 ? (
            <EmptyState emoji="📋" title="Sin pedidos registrados" />
          ) : (
            orders.map((o) => (
              <Card key={o.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    Pedido #{o.order_number}{o.customer_name ? ` · ${o.customer_name}` : ""}
                  </p>
                  <p className="text-xs text-muted">{dt(o.created_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={ORDER_STATUS_TONE[o.status] ?? "neutral"}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</Badge>
                  <span className="font-bold text-primary">{formatMoney(o.total, currency)}</span>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label="Eliminar pedido"
                    onClick={() => setDeleting({ kind: "pedido", id: o.id, label: `Pedido #${o.order_number}` })}
                  >
                    🗑️
                  </Button>
                </div>
              </Card>
            ))
          ))}

        {tab === "cuentas" &&
          (checks === null ? (
            <Skeleton className="h-40" />
          ) : checks.length === 0 ? (
            <EmptyState emoji="🍽️" title="Sin cuentas registradas" />
          ) : (
            checks.map((c) => (
              <Card key={c.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">Mesa {c.table_label}</p>
                  <p className="text-xs text-muted">{dt(c.opened_at)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={CHECK_STATUS_TONE[c.status] ?? "neutral"}>{CHECK_STATUS_LABELS[c.status] ?? c.status}</Badge>
                  <span className="font-bold text-primary">{formatMoney(c.total, currency)}</span>
                  {c.status === "closed" && (
                    <Button size="sm" variant="outline" aria-label="Reenviar recibo" onClick={() => setSharing(c)}>
                      🧾
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label="Eliminar cuenta"
                    onClick={() => setDeleting({ kind: "cuenta", id: c.id, label: `Cuenta de mesa ${c.table_label}` })}
                  >
                    🗑️
                  </Button>
                </div>
              </Card>
            ))
          ))}
      </div>

      <Dialog open={!!sharing} onClose={() => setSharing(null)} title={`Recibo · ${sharing?.table_label ?? ""}`}>
        {sharing && (
          <ReceiptShare
            token={sharing.public_token}
            message={[
              `🧾 *${tenantName}* — Recibo de venta`,
              `${sharing.table_label} · ${dt(sharing.closed_at ?? sharing.opened_at)}`,
              `*Total: ${formatMoney(sharing.total, currency)}*`,
              "",
              "Ver tu recibo: {url}",
              "¡Gracias por tu visita! 🙌",
            ].join("\n")}
          />
        )}
      </Dialog>

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar registro"
        description={
          deleting
            ? `¿Eliminar "${deleting.label}"? Esta acción no se puede deshacer. Si ya fue cobrado dentro de un turno de caja cerrado, el arqueo histórico de ese turno podría dejar de cuadrar con los reportes.`
            : ""
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="danger" loading={busy} onClick={confirmDelete}>Eliminar</Button>
          </>
        }
      />
    </div>
  );
}
