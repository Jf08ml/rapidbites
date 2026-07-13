"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useEventStream } from "@/components/useEventStream";

interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  url: string | null;
  created_at: string;
}

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours}h`;
  const days = Math.floor(hours / 24);
  return `hace ${days}d`;
}

// Mounted once in AdminShell for every /admin/* page, any role. Zero props — same
// self-resolving pattern as PushSubscriber: the SSE route and read route figure out
// tenant/role/user server-side via requireStaff(). Deliberately does NOT play
// alertSound's playAlertTone() — that already fires from the boards themselves
// (SalonBoard/StationDisplay/CashRegister) for these same events; this bell is a
// silent, persistent record for whoever wasn't looking at the moment it happened.
export function NotificationsBell() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEventStream<{ items: NotificationItem[]; unreadCount: number }>("/api/stream/notifications", (d) => {
    setItems(d.items);
    setUnreadCount(d.unreadCount);
  });

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next && unreadCount > 0) {
      const readThrough = items[0]?.created_at;
      setUnreadCount(0);
      fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readThrough }),
      }).catch(() => {});
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={panelId}
        aria-label={`Notificaciones${unreadCount > 0 ? `, ${unreadCount} sin leer` : ""}`}
        className="relative rounded-token border border-border px-2.5 py-1.5 text-muted hover:text-text"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[90vw] rounded-token border border-border bg-surface shadow-lg"
        >
          <p className="border-b border-border px-4 py-2 text-sm font-semibold text-text">Notificaciones</p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Sin notificaciones</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id} className="border-b border-border last:border-0">
                  <Link href={n.url ?? "#"} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-surface-2">
                    <p className="text-sm font-medium text-text">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-xs text-muted">{n.body}</p>}
                    <p className="mt-1 text-[11px] text-muted/70">{timeAgo(n.created_at)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
