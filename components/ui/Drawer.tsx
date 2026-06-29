"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";

// Side panel (right by default) / bottom sheet on mobile. Esc + backdrop close,
// body scroll locked, focus moved inside.
export function Drawer({
  open,
  onClose,
  title,
  children,
  side = "right",
  width = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  side?: "right" | "left";
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className={cn("fixed inset-0 z-50 flex", side === "right" ? "justify-end" : "justify-start")} onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "relative h-full w-full overflow-y-auto border-border bg-surface p-5 shadow-2xl outline-none",
          side === "right" ? "border-l motion-safe:animate-[slideInRight_.2s_ease]" : "border-r",
          width
        )}
      >
        {title && (
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-text">{title}</h2>
            <button onClick={onClose} aria-label="Cerrar" className="text-muted hover:text-text">
              ✕
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
