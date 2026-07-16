"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Dialog, Drawer, EmptyState, Skeleton, fieldClass, useToast } from "@/components/ui";
import { ReceiptShare } from "@/components/ReceiptShare";
import { formatMoney } from "@/lib/currency";
import { playAlertTone, unlockAudioOnFirstInteraction } from "@/lib/alertSound";

interface Session {
  id: string;
  opening_float: number;
  opened_at: string;
  cash_collected: number;
  total_collected: number;
  payment_count: number;
}
interface OpenCheck {
  id: string;
  table_label: string;
  total: number;
  status: string;
}
interface CheckDetail {
  id: string;
  table_label: string;
  status: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  public_token: string;
  items: Array<{ id: string; name: string; price: number; quantity: number; emoji: string | null }>;
}
interface PaySummary {
  payments: Array<{ id: string; method: string; amount: number }>;
  total: number;
  paid: number;
  remaining: number;
}

const toCents = (s: string) => Math.round(parseFloat(s || "0") * 100);
const METHODS = [
  { key: "cash", label: "Efectivo" },
  { key: "card", label: "Tarjeta" },
  { key: "transfer", label: "Transfer." },
] as const;

export function CashRegister({ currency, tenantName }: { currency: string; tenantName: string }) {
  const money = (c: number) => formatMoney(c, currency);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [checks, setChecks] = useState<OpenCheck[]>([]);
  const [openingFloat, setOpeningFloat] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const [detail, setDetail] = useState<CheckDetail | null>(null);
  const [paySummary, setPaySummary] = useState<PaySummary | null>(null);
  const [method, setMethod] = useState<string>("cash");
  const [amount, setAmount] = useState("");
  const [tip, setTip] = useState("");

  const [charged, setCharged] = useState(false);
  const [closing, setClosing] = useState(false);
  const [counted, setCounted] = useState("");
  const [arqueo, setArqueo] = useState<{ expected_cash: number; counted_cash: number; difference: number } | null>(null);

  const loadSession = useCallback(async () => {
    const res = await fetch("/api/cash-sessions");
    if (res.ok) setSession((await res.json()).session);
  }, []);

  // Tracks which check ids are currently `bill_requested`, so a sound only fires when
  // one just transitioned into that state (checks exist long before the bill is asked
  // for, so this is a status-transition diff, not a new-id diff). `null` until the
  // first load so opening Caja with bills already pending doesn't play a sound.
  const billRequestedIds = useRef<Set<string> | null>(null);

  const loadChecks = useCallback(async () => {
    const res = await fetch("/api/checks");
    if (res.ok) {
      const all: OpenCheck[] = (await res.json()).checks;
      all.sort((a, b) => (a.status === "bill_requested" ? -1 : 1) - (b.status === "bill_requested" ? -1 : 1));
      setChecks(all);

      const nextBillRequested = new Set(all.filter((c) => c.status === "bill_requested").map((c) => c.id));
      if (billRequestedIds.current && [...nextBillRequested].some((id) => !billRequestedIds.current!.has(id))) {
        playAlertTone();
      }
      billRequestedIds.current = nextBillRequested;
    }
  }, []);

  useEffect(() => unlockAudioOnFirstInteraction(), []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    Promise.all([loadSession(), loadChecks()]).then(() => setLoading(false));
    const id = setInterval(loadChecks, 7000);
    return () => clearInterval(id);
  }, [loadSession, loadChecks]);

  async function openRegister(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await fetch("/api/cash-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openingFloat: toCents(openingFloat) }),
      });
      setOpeningFloat("");
      await loadSession();
    } finally {
      setBusy(false);
    }
  }

  const selectCheck = useCallback(async (checkId: string) => {
    const [d, p] = await Promise.all([
      fetch(`/api/checks?id=${checkId}`).then((r) => r.json()),
      fetch(`/api/payments?checkId=${checkId}`).then((r) => r.json()),
    ]);
    setDetail(d.check);
    setPaySummary(p);
    setAmount(String((p.remaining / 100).toFixed(2)));
    setTip(String((d.check.tip / 100).toFixed(2)));
  }, []);

  async function applyTip() {
    if (!detail) return;
    await fetch("/api/checks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: detail.id, action: "set_tip", tip: toCents(tip) }),
    });
    await selectCheck(detail.id);
  }

  async function pay() {
    if (!detail) return;
    const cents = toCents(amount);
    if (cents <= 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkId: detail.id, method, amount: cents }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Error al registrar el pago");
        return;
      }
      await Promise.all([loadChecks(), loadSession()]);
      if (data.checkClosed) {
        // El drawer pasa a la pantalla de recibo (imprimir / WhatsApp / QR)
        // en vez de cerrarse — `detail` conserva la cuenta recién cobrada.
        setCharged(true);
      } else {
        await selectCheck(detail.id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function closeRegister() {
    if (!session) return;
    setBusy(true);
    try {
      const res = await fetch("/api/cash-sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: session.id, countedCash: toCents(counted) }),
      });
      const data = await res.json();
      if (res.ok) {
        setArqueo(data.session);
        setSession(null);
        setClosing(false);
        setCounted("");
      }
    } finally {
      setBusy(false);
    }
  }

  function closeDrawer() {
    setDetail(null);
    setPaySummary(null);
    setCharged(false);
  }

  // Texto de WhatsApp del recibo; {url} lo sustituye ReceiptShare por la URL pública.
  const receiptMessage = (d: CheckDetail) =>
    [
      `🧾 *${tenantName}* — Recibo de venta`,
      d.table_label,
      "──────────",
      ...d.items.map((it) => `${it.quantity}× ${it.name} · ${money(it.price * it.quantity)}`),
      "──────────",
      `Subtotal: ${money(d.subtotal)}`,
      `Impuesto: ${money(d.tax)}`,
      ...(d.tip > 0 ? [`Propina: ${money(d.tip)}`] : []),
      `*Total: ${money(d.total)}*`,
      "",
      "Ver tu recibo: {url}",
      "¡Gracias por tu visita! 🙌",
    ].join("\n");

  if (loading) return <Skeleton className="h-40" />;

  // Arqueo result
  if (arqueo) {
    return (
      <Card className="mx-auto max-w-sm space-y-3 p-6 text-center">
        <p className="text-lg font-bold">Caja cerrada — Arqueo</p>
        <div className="space-y-1 text-sm">
          <Row label="Efectivo esperado" value={money(arqueo.expected_cash)} />
          <Row label="Efectivo contado" value={money(arqueo.counted_cash)} />
          <div className="flex justify-between border-t border-border pt-1 text-base font-bold">
            <span>Diferencia</span>
            <span className={arqueo.difference === 0 ? "text-success" : arqueo.difference > 0 ? "text-info" : "text-danger"}>
              {arqueo.difference > 0 ? "+" : ""}{money(arqueo.difference)}
            </span>
          </div>
        </div>
        <Button className="mt-2" onClick={() => setArqueo(null)}>Abrir nueva caja</Button>
      </Card>
    );
  }

  // No open session
  if (!session) {
    return (
      <Card className="mx-auto max-w-sm space-y-4 p-6">
        <div>
          <p className="text-lg font-bold">Abrir caja</p>
          <p className="text-sm text-muted">Ingresa la base inicial de efectivo para empezar el turno.</p>
        </div>
        <form onSubmit={openRegister} className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-muted">$</span>
            <input type="number" step="0.01" min="0" value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)} placeholder="0.00" className={fieldClass} />
            <span className="text-xs text-muted">{currency}</span>
          </div>
          <Button type="submit" fullWidth loading={busy}>Abrir caja</Button>
        </form>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Session summary */}
      <Card className="flex items-center justify-between">
        <div className="text-sm">
          <p className="text-muted">Caja abierta · base {money(session.opening_float)}</p>
          <p className="text-xl font-bold">
            Cobrado: {money(session.total_collected)} <span className="text-sm font-normal text-muted">({session.payment_count} pagos)</span>
          </p>
        </div>
        <Button variant="danger" size="sm" onClick={() => setClosing(true)}>Cerrar caja</Button>
      </Card>

      {/* Open checks */}
      <div>
        <p className="mb-2 font-semibold">Cuentas abiertas</p>
        {checks.length === 0 ? (
          <EmptyState emoji="🧾" title="No hay cuentas abiertas" description="Las mesas con consumo aparecerán aquí para cobrar." />
        ) : (
          <div className="space-y-2">
            {checks.map((c) => (
              <button
                key={c.id}
                onClick={() => selectCheck(c.id)}
                className={`flex w-full items-center justify-between rounded-token border p-4 text-left transition-colors hover:border-primary ${
                  c.status === "bill_requested" ? "border-secondary bg-secondary/10" : "border-border bg-surface"
                }`}
              >
                <span className="font-medium">
                  {c.table_label}
                  {c.status === "bill_requested" && <span className="ml-2 text-xs text-secondary">pidió cuenta</span>}
                </span>
                <span className="text-lg font-bold text-primary tabular-nums">{money(c.total)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Charge drawer */}
      <Drawer
        open={!!(detail && paySummary)}
        onClose={closeDrawer}
        title={charged ? "Cuenta cobrada" : detail?.table_label}
      >
        {detail && charged ? (
          <div className="space-y-4">
            <div className="text-center">
              <p className="text-3xl">✅</p>
              <p className="text-sm text-muted">
                {detail.table_label} · <span className="font-bold text-text">{money(detail.total)}</span>
              </p>
            </div>
            <ReceiptShare token={detail.public_token} message={receiptMessage(detail)} />
            <Button variant="outline" fullWidth onClick={closeDrawer}>Listo</Button>
          </div>
        ) : detail && paySummary && (
          <div className="space-y-4">
            <Card className="space-y-1 p-3 text-sm">
              {detail.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span className="text-muted">{it.emoji ?? "•"} {it.name} × {it.quantity}</span>
                  <span className="text-muted">{money(it.price * it.quantity)}</span>
                </div>
              ))}
              <div className="mt-1 space-y-0.5 border-t border-border pt-1">
                <Row label="Subtotal" value={money(detail.subtotal)} />
                <Row label="Impuesto" value={money(detail.tax)} />
                <Row label="Propina" value={money(detail.tip)} />
                <div className="flex justify-between text-base font-bold"><span>Total</span><span className="text-primary">{money(detail.total)}</span></div>
              </div>
            </Card>

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="text-xs text-muted">Propina ($)</label>
                <input type="number" step="0.01" min="0" value={tip} onChange={(e) => setTip(e.target.value)} className={fieldClass} />
              </div>
              <Button variant="outline" onClick={applyTip}>Aplicar</Button>
            </div>

            {paySummary.payments.length > 0 && (
              <div className="space-y-1 text-sm">
                {paySummary.payments.map((p) => (
                  <div key={p.id} className="flex justify-between text-muted">
                    <span>{METHODS.find((m) => m.key === p.method)?.label ?? p.method}</span>
                    <span>{money(p.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-border pt-1 font-semibold">
                  <span>Falta</span>
                  <span className={paySummary.remaining === 0 ? "text-success" : "text-primary"}>{money(paySummary.remaining)}</span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m.key}
                    onClick={() => setMethod(m.key)}
                    className={`rounded-token border py-2 text-sm font-semibold transition-colors ${method === m.key ? "border-primary text-primary" : "border-border text-muted hover:text-text"}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted">$</span>
                <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={cnBig} />
              </div>
              <Button variant="success" fullWidth loading={busy} onClick={pay}>
                {`Registrar pago · ${money(toCents(amount))}`}
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Close register dialog */}
      <Dialog
        open={closing}
        onClose={() => setClosing(false)}
        title="Cerrar caja (arqueo)"
        footer={
          <>
            <Button variant="outline" onClick={() => setClosing(false)}>Cancelar</Button>
            <Button variant="danger" loading={busy} onClick={closeRegister}>Cerrar</Button>
          </>
        }
      >
        <div className="space-y-1 text-sm">
          <Row label="Base inicial" value={money(session.opening_float)} />
          <Row label="Efectivo cobrado" value={money(session.cash_collected)} />
          <div className="flex justify-between font-semibold"><span>Esperado en caja</span><span>{money(session.opening_float + session.cash_collected)}</span></div>
        </div>
        <div className="mt-4">
          <label className="text-xs text-muted">Efectivo contado ($)</label>
          <input type="number" step="0.01" min="0" value={counted} onChange={(e) => setCounted(e.target.value)} className={fieldClass} data-autofocus />
        </div>
      </Dialog>
    </div>
  );
}

const cnBig = "flex-1 rounded-token border border-border bg-surface px-3 py-2.5 text-lg font-bold text-text focus:border-primary focus:outline-none";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
