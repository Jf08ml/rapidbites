"use client";

import { cn } from "./cn";

// Segmented control / tabs. Controlled by `value`/`onChange`.
export function Tabs<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; badge?: string | number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("inline-flex gap-1 rounded-token border border-border bg-surface-2 p-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-[calc(var(--radius)-0.25rem)] px-3 py-1.5 text-sm font-semibold transition-colors",
              active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"
            )}
          >
            {o.label}
            {o.badge !== undefined && <span className="ml-1.5 text-xs text-muted">{o.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
