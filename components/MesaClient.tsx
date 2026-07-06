"use client";

import { useCallback, useState } from "react";
import type { MesaMenuItem, Waiter } from "@/app/(tenant)/mesa/[token]/page";
import { useEventStream } from "@/components/useEventStream";
import { Button } from "@/components/ui";
import { formatMoney } from "@/lib/currency";

interface CheckItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  emoji: string | null;
  order_status: string;
}

interface Check {
  id: string;
  status: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  items: CheckItem[];
}

interface PendingItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  emoji: string | null;
}

interface PendingRound {
  id: string;
  created_at: string;
  items: PendingItem[];
}

interface MesaData {
  check: Check | null;
  pending: PendingRound[];
}

interface Props {
  token: string;
  tenantName: string;
  tableId: string;
  tableLabel: string;
  menu: MesaMenuItem[];
  waiters: Waiter[];
  currency: string;
}

export function MesaClient({ token, tenantName, tableId, tableLabel, menu, waiters, currency }: Props) {
  const money = (cents: number) => formatMoney(cents, currency);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [check, setCheck] = useState<Check | null>(null);
  const [pending, setPending] = useState<PendingRound[]>([]);
  const [waiterId, setWaiterId] = useState("");
  const [tab, setTab] = useState<"menu" | "cuenta">("menu");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const categories = [...new Set(menu.map((m) => m.category))];

  useEventStream<MesaData>(`/api/stream/mesa/${token}`, (d) => {
    setCheck(d.check);
    setPending(d.pending ?? []);
  });

  const loadCheck = useCallback(async () => {
    const res = await fetch(`/api/mesa/${token}`);
    if (res.ok) {
      const d = (await res.json()) as MesaData;
      setCheck(d.check);
      setPending(d.pending ?? []);
    }
  }, [token]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  function adjust(id: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  const cartLines = Object.entries(cart).map(([id, qty]) => {
    const m = menu.find((x) => x.id === id)!;
    return { ...m, quantity: qty };
  });
  const cartTotal = cartLines.reduce((s, l) => s + l.price * l.quantity, 0);
  const cartCount = cartLines.reduce((s, l) => s + l.quantity, 0);

  async function placeOrder() {
    if (cartLines.length === 0) return;
    setSending(true);
    try {
      const res = await fetch(`/api/mesa/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cartLines.map((l) => ({ id: l.id, name: l.name, price: l.price, quantity: l.quantity, emoji: l.emoji })),
          requestedWaiterId: waiterId || null,
        }),
      });
      if (res.ok) {
        setCart({});
        await loadCheck();
        setTab("cuenta");
        flash("¡Pedido enviado al mesero! 🙋");
      } else {
        flash((await res.json()).error ?? "Error al enviar");
      }
    } finally {
      setSending(false);
    }
  }

  async function callWaiter(type: "call" | "bill") {
    const res = await fetch(`/api/waiter-calls`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableId, type }),
    });
    if (res.ok) flash(type === "bill" ? "Pedimos tu cuenta 🧾" : "El mesero viene en camino 🙋");
  }

  return (
    <div className="min-h-screen bg-bg pb-28 text-text">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur">
        <p className="text-xs text-muted">{tenantName}</p>
        <p className="text-lg font-bold">{tableLabel}</p>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-border">
        {(["menu", "cuenta"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-3 text-sm font-semibold transition-colors ${
              tab === t ? "border-b-2 border-primary text-primary" : "text-muted"
            }`}
          >
            {t === "menu" ? "Carta" : "Mi cuenta"}
            {t === "cuenta" && check && check.items.length > 0 && (
              <span className="ml-1 text-xs">({money(check.total)})</span>
            )}
          </button>
        ))}
      </div>

      <main className="mx-auto max-w-2xl px-4 py-5">
        {tab === "menu" ? (
          <div className="space-y-7">
            {categories.map((cat) => (
              <section key={cat}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{cat}</h2>
                <div className="space-y-3">
                  {menu.filter((m) => m.category === cat).map((m) => (
                    <div key={m.id} className="flex items-center gap-3 rounded-token border border-border bg-surface p-3">
                      <span className="shrink-0 text-2xl">{m.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-text">{m.name}</p>
                        {m.description && <p className="line-clamp-1 text-xs text-muted">{m.description}</p>}
                        <p className="text-sm font-bold text-primary">{money(m.price)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {cart[m.id] ? (
                          <>
                            <button onClick={() => adjust(m.id, -1)} className="h-7 w-7 rounded-token bg-surface-2 text-text">−</button>
                            <span className="w-5 text-center">{cart[m.id]}</span>
                            <button onClick={() => adjust(m.id, +1)} className="h-7 w-7 rounded-token bg-primary text-on-primary">+</button>
                          </>
                        ) : (
                          <button onClick={() => adjust(m.id, +1)} className="rounded-token bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary hover:opacity-90">
                            Agregar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Rondas esperando confirmación del mesero */}
            {pending.length > 0 && (
              <div className="space-y-1 rounded-token border border-warning/50 bg-warning/5 p-4">
                <p className="mb-1 text-xs font-semibold text-warning">⏳ Esperando confirmación del mesero</p>
                {pending.flatMap((r) => r.items).map((it) => (
                  <div key={it.id} className="flex justify-between text-sm">
                    <span className="text-muted">{it.emoji ?? "•"} {it.name} × {it.quantity}</span>
                    <span className="text-muted">{money(it.price * it.quantity)}</span>
                  </div>
                ))}
              </div>
            )}

            {!check || check.items.length === 0 ? (
              pending.length === 0 && <p className="py-12 text-center text-muted">Aún no has pedido nada.</p>
            ) : (
              <>
                <div className="space-y-1 rounded-token border border-border bg-surface p-4">
                  {check.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-sm">
                      <span className="text-muted">
                        {it.emoji ?? "•"} {it.name} × {it.quantity}
                        {it.order_status === "ready" && <span className="ml-2 text-xs text-success">listo</span>}
                        {it.order_status === "served" && <span className="ml-2 text-xs text-muted">servido</span>}
                      </span>
                      <span className="text-muted">{money(it.price * it.quantity)}</span>
                    </div>
                  ))}
                  <div className="mt-2 space-y-1 border-t border-border pt-2 text-sm">
                    <div className="flex justify-between text-muted"><span>Subtotal</span><span>{money(check.subtotal)}</span></div>
                    <div className="flex justify-between text-muted"><span>Impuesto</span><span>{money(check.tax)}</span></div>
                    <div className="flex justify-between text-base font-bold"><span>Total</span><span className="text-primary">{money(check.total)}</span></div>
                  </div>
                </div>
                <Button variant="outline" fullWidth onClick={() => callWaiter("bill")}>🧾 Pedir la cuenta</Button>
              </>
            )}
            <Button variant="outline" fullWidth onClick={() => callWaiter("call")}>🙋 Llamar al mesero</Button>
          </div>
        )}
      </main>

      {/* Cart bar */}
      {cartCount > 0 && tab === "menu" && (
        <div className="fixed inset-x-0 bottom-0 border-t border-border bg-surface/95 p-4 backdrop-blur">
          <div className="mx-auto max-w-2xl space-y-2">
            {waiters.length > 0 && (
              <select
                value={waiterId}
                onChange={(e) => setWaiterId(e.target.value)}
                className="w-full rounded-token border border-border bg-surface px-3 py-2.5 text-sm text-text"
              >
                <option value="">¿Quién te atiende? (opcional)</option>
                {waiters.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            )}
            <Button fullWidth loading={sending} onClick={placeOrder} className="justify-between">
              <span>{sending ? "Enviando…" : `Enviar ${cartCount} al mesero`}</span>
              <span>{money(cartTotal)}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed inset-x-0 bottom-24 flex justify-center px-4">
          <div className="rounded-full bg-text px-5 py-2 text-sm font-semibold text-bg shadow-lg">{toast}</div>
        </div>
      )}
    </div>
  );
}
