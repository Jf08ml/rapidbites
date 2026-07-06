"use client";

import { useState } from "react";
import type { Order } from "@/app/(tenant)/admin/pedidos/page";
import { Button, Card, Badge, EmptyState, useToast, type Tone } from "@/components/ui";
import { formatMoney, formatDateTime } from "@/lib/currency";

const STATUS_LABELS: Record<Order["status"], string> = {
  pending: "Pendiente",
  preparing: "Preparando",
  on_the_way: "En camino",
  delivered: "Entregado",
};

const STATUS_NEXT: Record<Order["status"], Order["status"] | null> = {
  pending: "preparing",
  preparing: "on_the_way",
  on_the_way: "delivered",
  delivered: null,
};

const STATUS_TONE: Record<Order["status"], Tone> = {
  pending: "warning",
  preparing: "info",
  on_the_way: "primary",
  delivered: "success",
};

export function OrdersBoard({
  initialOrders,
  currency,
  timezone,
}: {
  initialOrders: Order[];
  currency: string;
  timezone: string;
}) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [loading, setLoading] = useState<string | null>(null);
  const toast = useToast();

  async function advanceStatus(order: Order) {
    const next = STATUS_NEXT[order.status];
    if (!next) return;
    setLoading(order.id);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, status: next }),
      });
      if (!res.ok) throw new Error("Error actualizando estado");
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: next } : o)).filter((o) => o.status !== "delivered"));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(null);
    }
  }

  if (orders.length === 0) {
    return <EmptyState emoji="🎉" title="Sin pedidos activos" description="Los pedidos nuevos aparecerán aquí en tiempo real." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{orders.length} pedido(s) activo(s)</p>
        <Button size="sm" variant="ghost" onClick={() => window.location.reload()}>↻ Actualizar</Button>
      </div>

      {orders.map((order) => {
        const next = STATUS_NEXT[order.status];
        return (
          <Card key={order.id} className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-bold">Pedido #{order.order_number}</p>
                <p className="text-sm text-muted">
                  {formatDateTime(order.created_at, timezone, { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABELS[order.status]}</Badge>
            </div>

            <div className="space-y-1 text-sm text-muted">
              <p>👤 {order.customer_name}</p>
              <p>📞 <a href={`tel:${order.customer_phone}`} className="text-primary">{order.customer_phone}</a></p>
              <p>📍 {order.customer_address}</p>
            </div>

            <div className="space-y-1 border-t border-border pt-3">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-muted">{item.emoji ?? "•"} {item.name} × {item.quantity}</span>
                  <span className="text-muted">{formatMoney(item.price * item.quantity, currency)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-border pt-2 font-bold">
                <span>Total</span>
                <span className="text-primary">{formatMoney(order.total, currency)}</span>
              </div>
            </div>

            {next && (
              <Button fullWidth loading={loading === order.id} onClick={() => advanceStatus(order)}>
                {`Marcar como: ${STATUS_LABELS[next]}`}
              </Button>
            )}
          </Card>
        );
      })}
    </div>
  );
}
