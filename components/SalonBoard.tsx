"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SalonMenuItem } from "@/app/(tenant)/admin/salon/page";
import { useEventStream } from "@/components/useEventStream";
import { Button, Card, Drawer, EmptyState, useToast } from "@/components/ui";
import { formatMoney } from "@/lib/currency";
import { playAlertTone, unlockAudioOnFirstInteraction } from "@/lib/alertSound";

interface Table {
  id: string;
  label: string;
  zone: string;
  status: "free" | "occupied" | "bill_requested" | "cleaning";
  check_id: string | null;
  check_total: number | null;
  pending_calls: number;
  pos_x: number | null;
  pos_y: number | null;
}
interface CheckItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  emoji: string | null;
  order_status: string;
}
interface CheckDetail {
  id: string;
  table_label: string;
  status: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  items: CheckItem[];
}
interface WaiterCall {
  id: string;
  table_label: string;
  type: string;
}
interface PendingItem {
  id: string;
  menu_item_id: string | null;
  name: string;
  price: number;
  quantity: number;
  emoji: string | null;
}
interface PendingOrder {
  id: string;
  table_label: string;
  requested_waiter_id: string | null;
  requested_waiter_name: string | null;
  total: number;
  created_at: string;
  items: PendingItem[];
}

const FULL_ACCESS = ["admin", "owner", "manager"];

const STATUS_RING: Record<Table["status"], string> = {
  free: "border-success/60 bg-success/5",
  occupied: "border-primary/60 bg-primary/10",
  bill_requested: "border-secondary/60 bg-secondary/10",
  cleaning: "border-border bg-surface-2",
};

export function SalonBoard({
  menu,
  currentUserId,
  currentRole,
  currency,
}: {
  menu: SalonMenuItem[];
  taxRate: number;
  currentUserId: string;
  currentRole: string;
  currency: string;
}) {
  const money = (cents: number) => formatMoney(cents, currency);
  const [tables, setTables] = useState<Table[]>([]);
  const [calls, setCalls] = useState<WaiterCall[]>([]);
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [activeCheck, setActiveCheck] = useState<CheckDetail | null>(null);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => unlockAudioOnFirstInteraction(), []);

  // Tracks ids already seen so a sound only fires for genuinely NEW calls/orders,
  // not on every refresh of ones already on screen. `null` until the first emission
  // so the initial page load doesn't play a sound for everything already pending.
  const seenIds = useRef<Set<string> | null>(null);

  useEventStream<{ tables: Table[]; calls: WaiterCall[]; pending: PendingOrder[] }>("/api/stream/salon", (d) => {
    setTables(d.tables);
    setCalls(d.calls);
    setPending(d.pending ?? []);

    const nextIds = new Set([...d.calls.map((c) => c.id), ...(d.pending ?? []).map((p) => p.id)]);
    if (seenIds.current && [...nextIds].some((id) => !seenIds.current!.has(id))) {
      playAlertTone();
    }
    seenIds.current = nextIds;
  });

  const loadTables = useCallback(async () => {
    const [tRes, cRes] = await Promise.all([fetch("/api/tables"), fetch("/api/waiter-calls")]);
    if (tRes.ok) setTables((await tRes.json()).tables);
    if (cRes.ok) setCalls((await cRes.json()).calls);
  }, []);

  const isFull = FULL_ACCESS.includes(currentRole);
  const visiblePending = pending.filter(
    (p) => isFull || p.requested_waiter_id === currentUserId || p.requested_waiter_id === null
  );

  async function confirmPending(orderId: string, items?: PendingItem[]) {
    setBusy(true);
    setPending((prev) => prev.filter((p) => p.id !== orderId));
    try {
      await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          action: "confirm",
          ...(items ? { items: items.map((l) => ({ id: l.menu_item_id, name: l.name, price: l.price, quantity: l.quantity, emoji: l.emoji })) } : {}),
        }),
      });
      toast.success("Pedido enviado a cocina");
      await loadTables();
    } finally {
      setBusy(false);
    }
  }

  async function rejectPending(orderId: string) {
    setBusy(true);
    setPending((prev) => prev.filter((p) => p.id !== orderId));
    try {
      await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action: "reject" }),
      });
    } finally {
      setBusy(false);
    }
  }

  const openCheck = useCallback(async (checkId: string) => {
    const res = await fetch(`/api/checks?id=${checkId}`);
    if (res.ok) setActiveCheck((await res.json()).check);
  }, []);

  async function handleTableClick(t: Table) {
    if (t.check_id) {
      await openCheck(t.check_id);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableId: t.id }),
      });
      if (res.ok) {
        const { check } = await res.json();
        await loadTables();
        await openCheck(check.id);
      }
    } finally {
      setBusy(false);
    }
  }

  function adjust(itemId: string, delta: number) {
    setDraft((prev) => {
      const next = Math.max(0, (prev[itemId] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  }

  const draftLines = Object.entries(draft).map(([id, qty]) => {
    const m = menu.find((x) => x.id === id)!;
    return { ...m, quantity: qty };
  });
  const draftTotal = draftLines.reduce((s, l) => s + l.price * l.quantity, 0);

  async function sendRound() {
    if (!activeCheck || draftLines.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType: "dine_in",
          checkId: activeCheck.id,
          items: draftLines.map((l) => ({ id: l.id, name: l.name, price: l.price, quantity: l.quantity, emoji: l.emoji })),
        }),
      });
      if (res.ok) {
        setDraft({});
        await openCheck(activeCheck.id);
        await loadTables();
      } else {
        toast.error((await res.json()).error ?? "Error enviando comanda");
      }
    } finally {
      setBusy(false);
    }
  }

  async function checkAction(action: "request_bill" | "close") {
    if (!activeCheck) return;
    setBusy(true);
    try {
      await fetch("/api/checks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeCheck.id, action }),
      });
      if (action === "close") setActiveCheck(null);
      else await openCheck(activeCheck.id);
      await loadTables();
    } finally {
      setBusy(false);
    }
  }

  async function attendCall(id: string) {
    await fetch("/api/waiter-calls", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadTables();
  }

  return (
    <div className="space-y-6">
      {/* Waiter calls */}
      {calls.length > 0 && (
        <Card className="space-y-2 border-secondary/50 bg-secondary/10">
          <p className="text-sm font-semibold text-secondary">🔔 Llamadas pendientes</p>
          {calls.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-sm">
              <span>{c.table_label} — {c.type === "bill" ? "pide la cuenta" : "llama al mesero"}</span>
              <button onClick={() => attendCall(c.id)} className="text-xs text-secondary underline">Atender</button>
            </div>
          ))}
        </Card>
      )}

      {/* Pending customer orders */}
      {visiblePending.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-warning">🙋 Pedidos por confirmar</p>
          {visiblePending.map((p) => (
            <PendingOrderCard key={p.id} order={p} menu={menu} busy={busy} onConfirm={confirmPending} onReject={rejectPending} currency={currency} />
          ))}
        </div>
      )}

      {/* Floor plan + grid */}
      {tables.length === 0 ? (
        <EmptyState emoji="🪑" title="No hay mesas" description="Créalas en la sección Mesas para empezar a atender." />
      ) : (
        (() => {
          const placed = tables.filter((t) => t.pos_x != null && t.pos_y != null);
          const unplaced = tables.filter((t) => t.pos_x == null);
          return (
            <div className="space-y-4">
              {placed.length > 0 && (
                <div className="overflow-x-auto pb-1">
                  <div
                    className="@container relative aspect-[3/2] w-full min-w-[560px] overflow-hidden rounded-token border border-border bg-surface-2"
                    style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
                  >
                    {placed.map((t) => (
                      <button
                        key={t.id}
                        disabled={busy}
                        onClick={() => handleTableClick(t)}
                        style={{ left: `${(t.pos_x as number) / 100}%`, top: `${(t.pos_y as number) / 100}%` }}
                        className={`absolute flex w-[8cqw] h-[8cqw] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden rounded-token border-2 px-0.5 text-center shadow transition-colors disabled:opacity-50 ${STATUS_RING[t.status]}`}
                      >
                        {t.pending_calls > 0 && <span className="absolute -right-1 -top-1 text-xs">🔔</span>}
                        <span className="text-[clamp(9px,2.2cqw,13px)] font-bold leading-tight">{t.label}</span>
                        {t.check_total != null && <span className="text-[clamp(8px,1.9cqw,11px)] font-bold text-primary tabular-nums">{money(t.check_total)}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {unplaced.length > 0 && (
                <div>
                  {placed.length > 0 && (
                    <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">Sin ubicar en el plano</p>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {unplaced.map((t) => (
                      <button
                        key={t.id}
                        disabled={busy}
                        onClick={() => handleTableClick(t)}
                        className={`relative rounded-token border-2 p-4 text-left transition-colors disabled:opacity-50 ${STATUS_RING[t.status]}`}
                      >
                        {t.pending_calls > 0 && <span className="absolute right-2 top-2 text-xs">🔔</span>}
                        <p className="font-bold">{t.label}</p>
                        <p className="text-xs text-muted">{t.zone}</p>
                        {t.check_total != null && <p className="mt-2 text-sm font-bold text-primary tabular-nums">{money(t.check_total)}</p>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* Check drawer */}
      <Drawer open={!!activeCheck} onClose={() => setActiveCheck(null)} title={activeCheck?.table_label}>
        {activeCheck && (
          <div className="space-y-5">
            <div className="space-y-1">
              {activeCheck.items.length === 0 ? (
                <p className="text-sm text-muted">Sin consumos aún.</p>
              ) : (
                activeCheck.items.map((it) => (
                  <div key={it.id} className="flex justify-between text-sm">
                    <span className="text-muted">{it.emoji ?? "•"} {it.name} × {it.quantity}</span>
                    <span className="text-muted">{money(it.price * it.quantity)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1 border-t border-border pt-3 text-sm">
              <div className="flex justify-between text-muted"><span>Subtotal</span><span>{money(activeCheck.subtotal)}</span></div>
              <div className="flex justify-between text-muted"><span>Impuesto</span><span>{money(activeCheck.tax)}</span></div>
              <div className="flex justify-between text-base font-bold"><span>Total</span><span className="text-primary">{money(activeCheck.total)}</span></div>
            </div>

            {/* Add round */}
            <div className="border-t border-border pt-3">
              <p className="mb-2 font-semibold">Agregar comanda</p>
              <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {menu.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-muted">{m.emoji} {m.name}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button onClick={() => adjust(m.id, -1)} className="h-6 w-6 rounded-token bg-surface-2">−</button>
                      <span className="w-5 text-center">{draft[m.id] ?? 0}</span>
                      <button onClick={() => adjust(m.id, +1)} className="h-6 w-6 rounded-token bg-surface-2">+</button>
                    </div>
                  </div>
                ))}
              </div>
              {draftLines.length > 0 && (
                <Button fullWidth className="mt-3" loading={busy} onClick={sendRound}>Enviar a cocina · {money(draftTotal)}</Button>
              )}
            </div>

            <div className="flex gap-2 border-t border-border pt-3">
              <Button variant="outline" fullWidth onClick={() => checkAction("request_bill")} disabled={busy}>Pedir cuenta</Button>
              <Button variant="outline" fullWidth onClick={() => checkAction("close")} disabled={busy} title="Cierra la mesa sin registrar pago. Para cobrar usa Caja.">
                Cerrar sin cobro
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

interface DraftLine {
  menu_item_id: string | null;
  name: string;
  price: number;
  emoji: string | null;
  quantity: number;
}

function PendingOrderCard({
  order,
  menu,
  busy,
  onConfirm,
  onReject,
  currency,
}: {
  order: PendingOrder;
  menu: SalonMenuItem[];
  busy: boolean;
  onConfirm: (orderId: string, items?: PendingItem[]) => void;
  onReject: (orderId: string) => void;
  currency: string;
}) {
  const money = (cents: number) => formatMoney(cents, currency);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DraftLine[]>(() =>
    order.items.map((it) => ({ menu_item_id: it.menu_item_id, name: it.name, price: it.price, emoji: it.emoji, quantity: it.quantity }))
  );

  function adjust(menuItemId: string | null, name: string, price: number, emoji: string | null, delta: number) {
    setDraft((prev) => {
      const idx = prev.findIndex((l) => l.menu_item_id === menuItemId && l.name === name);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { menu_item_id: menuItemId, name, price, emoji, quantity: delta }];
      }
      const next = [...prev];
      const q = next[idx].quantity + delta;
      if (q <= 0) next.splice(idx, 1);
      else next[idx] = { ...next[idx], quantity: q };
      return next;
    });
  }

  const draftLines = editing
    ? draft
    : order.items.map((it) => ({ menu_item_id: it.menu_item_id, name: it.name, price: it.price, emoji: it.emoji, quantity: it.quantity }));
  const draftTotal = draftLines.reduce((s, l) => s + l.price * l.quantity, 0);
  const asPendingItems: PendingItem[] = draftLines.map((l, i) => ({
    id: String(i), menu_item_id: l.menu_item_id, name: l.name, price: l.price, quantity: l.quantity, emoji: l.emoji,
  }));

  return (
    <Card className="border-warning/50 bg-warning/5">
      <div className="flex items-center justify-between">
        <p className="font-bold">{order.table_label}</p>
        <span className="text-xs text-muted">{order.requested_waiter_name ? `para ${order.requested_waiter_name}` : "cualquier mesero"}</span>
      </div>

      <div className="mt-2 space-y-1">
        {draftLines.map((l, i) => (
          <div key={`${l.menu_item_id ?? l.name}-${i}`} className="flex items-center justify-between text-sm">
            <span>{l.emoji ?? "•"} {l.name}</span>
            {editing ? (
              <div className="flex items-center gap-2">
                <button onClick={() => adjust(l.menu_item_id, l.name, l.price, l.emoji, -1)} className="h-6 w-6 rounded-token bg-surface-2">−</button>
                <span className="w-5 text-center">{l.quantity}</span>
                <button onClick={() => adjust(l.menu_item_id, l.name, l.price, l.emoji, +1)} className="h-6 w-6 rounded-token bg-surface-2">+</button>
              </div>
            ) : (
              <span className="text-muted">× {l.quantity}</span>
            )}
          </div>
        ))}
      </div>

      {editing && (
        <div className="mt-3 border-t border-warning/30 pt-3">
          <p className="mb-1 text-xs font-semibold text-muted">Agregar productos</p>
          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {menu.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-muted">{m.emoji} {m.name}</span>
                <button onClick={() => adjust(m.id, m.name, m.price, m.emoji, +1)} className="rounded-token bg-surface-2 px-2 py-0.5">+</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between">
        <span className="text-sm font-bold text-primary tabular-nums">{money(draftTotal)}</span>
        <div className="flex gap-2">
          {!editing ? (
            <>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => onReject(order.id)}>Rechazar</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>Editar</Button>
              <Button size="sm" disabled={busy} onClick={() => onConfirm(order.id)}>Confirmar</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>Cancelar</Button>
              <Button size="sm" disabled={busy || draftLines.length === 0} onClick={() => onConfirm(order.id, asPendingItems)}>Confirmar y enviar</Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
