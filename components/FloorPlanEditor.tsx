"use client";

import { useEffect, useRef } from "react";

// Drag-and-drop floor plan editor (admin). Tables are positioned on a 2D canvas;
// pos_x/pos_y are stored as hundredths of a percent (0–10000) so the plan is
// responsive. Saves each move to /api/tables. No external dnd dependency.
export interface PlanTable {
  id: string;
  label: string;
  pos_x: number | null;
  pos_y: number | null;
}

export function FloorPlanEditor<T extends PlanTable>({
  tables,
  onChange,
}: {
  tables: T[];
  onChange: (next: T[]) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragId = useRef<string | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  // Latest tables for the drag handlers (window listeners), updated after render.
  const snapshot = useRef<T[]>(tables);
  useEffect(() => {
    snapshot.current = tables;
  });

  function patch(id: string, pos_x: number | null, pos_y: number | null) {
    fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, pos_x, pos_y }),
    });
  }

  function moveTo(clientX: number, clientY: number) {
    const id = dragId.current;
    const el = canvasRef.current;
    if (!id || !el) return;
    const r = el.getBoundingClientRect();
    const xPct = Math.max(3, Math.min(97, ((clientX - r.left) / r.width) * 100));
    const yPct = Math.max(5, Math.min(95, ((clientY - r.top) / r.height) * 100));
    const px = Math.round(xPct * 100);
    const py = Math.round(yPct * 100);
    last.current = { x: px, y: py };
    onChange(snapshot.current.map((t) => (t.id === id ? { ...t, pos_x: px, pos_y: py } : t)));
  }

  const onWinMove = (e: PointerEvent) => moveTo(e.clientX, e.clientY);
  const onWinUp = () => {
    window.removeEventListener("pointermove", onWinMove);
    window.removeEventListener("pointerup", onWinUp);
    window.removeEventListener("pointercancel", onWinUp);
    const id = dragId.current;
    dragId.current = null;
    if (id && last.current) patch(id, last.current.x, last.current.y);
  };

  function startDrag(e: React.PointerEvent, t: T) {
    if (t.pos_x == null) return;
    e.preventDefault();
    dragId.current = t.id;
    last.current = { x: t.pos_x, y: t.pos_y ?? 5000 };
    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("pointercancel", onWinUp);
  }

  function place(t: T) {
    onChange(tables.map((x) => (x.id === t.id ? { ...x, pos_x: 5000, pos_y: 5000 } : x)));
    patch(t.id, 5000, 5000);
  }

  function removeFromPlan(t: T) {
    onChange(tables.map((x) => (x.id === t.id ? { ...x, pos_x: null, pos_y: null } : x)));
    patch(t.id, null, null);
  }

  const placed = tables.filter((t) => t.pos_x != null && t.pos_y != null);
  const unplaced = tables.filter((t) => t.pos_x == null);

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">Arrastra las mesas para ubicarlas como en tu salón. Los cambios se guardan solos.</p>

      {/* Scrolls horizontally on narrow screens instead of squishing the plan. */}
      <div className="overflow-x-auto pb-1">
      <div
        ref={canvasRef}
        className="@container relative aspect-[3/2] w-full min-w-[560px] select-none overflow-hidden rounded-token border border-border bg-surface-2"
        style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
      >
        {placed.map((t) => (
          <button
            key={t.id}
            onPointerDown={(e) => startDrag(e, t)}
            style={{ left: `${(t.pos_x as number) / 100}%`, top: `${(t.pos_y as number) / 100}%` }}
            className="group absolute flex w-[8cqw] h-[8cqw] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center overflow-hidden rounded-token border-2 border-primary/60 bg-primary/15 px-0.5 text-center text-[clamp(9px,2.2cqw,13px)] font-bold leading-tight text-text shadow active:cursor-grabbing"
          >
            {t.label}
            <span
              role="button"
              aria-label="Quitar del plano"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); removeFromPlan(t); }}
              className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[10px] text-white"
            >
              ✕
            </span>
          </button>
        ))}
        {placed.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted">
            Coloca mesas desde la bandeja de abajo y arrástralas a su sitio.
          </p>
        )}
      </div>
      </div>

      {unplaced.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">Sin ubicar</p>
          <div className="flex flex-wrap gap-2">
            {unplaced.map((t) => (
              <button
                key={t.id}
                onClick={() => place(t)}
                className="rounded-token border border-dashed border-border px-3 py-2 text-sm transition-colors hover:border-primary"
              >
                {t.label} <span className="text-xs text-muted">+ colocar</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
