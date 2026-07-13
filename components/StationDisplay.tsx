"use client";

import { useEffect, useRef, useState } from "react";
import { useEventStream } from "@/components/useEventStream";
import { EmptyState, Skeleton } from "@/components/ui";
import { playAlertTone, unlockAudioOnFirstInteraction } from "@/lib/alertSound";

interface TicketItem {
  id: string;
  name: string;
  quantity: number;
  emoji?: string;
  prep_status: "pending" | "ready" | "served";
}

interface Ticket {
  id: string;
  order_number: number;
  table_label: string | null;
  status: "in_kitchen" | "ready";
  created_at: string;
  items: TicketItem[];
}

const NEXT: Record<Ticket["status"], { lineStatus: "ready" | "served"; label: string }> = {
  in_kitchen: { lineStatus: "ready", label: "Marcar listo" },
  ready: { lineStatus: "served", label: "Marcar servido" },
};

function minutesAgo(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}

// Shared kitchen/bar display (KDS). High contrast, large touch targets, priority by age.
export function StationDisplay({
  station,
  streamUrl,
  emptyEmoji,
  emptyLabel,
}: {
  station: "kitchen" | "bar";
  streamUrl: string;
  emptyEmoji: string;
  emptyLabel: string;
}) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => unlockAudioOnFirstInteraction(), []);

  // Only brand-new ticket ids trigger a sound — a ticket moving in_kitchen→ready
  // keeps the same id and shouldn't re-alert (that's usually this same screen's doing).
  const seenIds = useRef<Set<string> | null>(null);

  useEventStream<Ticket[]>(streamUrl, (data) => {
    setTickets(data);
    setLoading(false);

    const nextIds = new Set(data.map((t) => t.id));
    if (seenIds.current && [...nextIds].some((id) => !seenIds.current!.has(id))) {
      playAlertTone();
    }
    seenIds.current = nextIds;
  });

  async function advance(t: Ticket) {
    const next = NEXT[t.status];
    setTickets((prev) => prev.filter((x) => x.id !== t.id)); // optimistic; SSE reconciles
    await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: t.id, station, lineStatus: next.lineStatus }),
    });
  }

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40" />)}
      </div>
    );
  }

  if (tickets.length === 0) {
    return <EmptyState emoji={emptyEmoji} title={emptyLabel} description="Las comandas confirmadas aparecerán aquí en tiempo real." />;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {tickets.map((t) => {
        const mins = minutesAgo(t.created_at);
        const ready = t.status === "ready";
        // Priority: fresh → neutral, >7min → warning, >12min → danger.
        const accent = ready
          ? "border-success bg-success/10"
          : mins >= 12
          ? "border-danger bg-danger/10"
          : mins >= 7
          ? "border-warning bg-warning/10"
          : "border-border bg-surface";
        return (
          <div key={t.id} className={`flex flex-col rounded-token border-2 p-4 ${accent}`}>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xl font-extrabold">{t.table_label ?? `#${t.order_number}`}</p>
              <span className={`rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ${mins >= 12 && !ready ? "bg-danger text-white" : "text-muted"}`}>
                {mins <= 0 ? "ahora" : `${mins} min`}
              </span>
            </div>
            <ul className="mb-4 flex-1 space-y-1.5">
              {t.items.map((it) => (
                <li key={it.id} className="flex items-baseline gap-2 text-lg leading-tight">
                  <span className="font-extrabold tabular-nums">{it.quantity}×</span>
                  <span>{it.emoji ?? ""} {it.name}</span>
                  {it.prep_status === "ready" && <span className="ml-auto text-sm text-success">✓</span>}
                </li>
              ))}
            </ul>
            <button
              onClick={() => advance(t)}
              className={`w-full rounded-token py-3 text-base font-bold text-white transition-opacity hover:opacity-90 ${ready ? "bg-success" : "bg-primary text-on-primary"}`}
            >
              {NEXT[t.status].label}
            </button>
          </div>
        );
      })}
    </div>
  );
}
