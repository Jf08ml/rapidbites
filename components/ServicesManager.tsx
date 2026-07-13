"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui";

interface ServicesFields {
  enable_delivery: boolean;
  enable_dinein: boolean;
}

// Which customer-facing channels this tenant offers. Both start delivery-only for
// self-registered tenants (see 002_restaurant.sql defaults) — this is the only
// self-service way to turn dine-in (or delivery) on/off afterward.
export function ServicesManager({ initial }: { initial: ServicesFields }) {
  const [delivery, setDelivery] = useState(initial.enable_delivery);
  const [dinein, setDinein] = useState(initial.enable_dinein);
  const [saving, setSaving] = useState<"delivery" | "dinein" | null>(null);
  const toast = useToast();
  const router = useRouter();

  async function toggle(field: "enable_delivery" | "enable_dinein", current: boolean, apply: (v: boolean) => void, key: "delivery" | "dinein") {
    const next = !current;
    setSaving(key);
    try {
      const res = await fetch("/api/tenant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "No se pudo guardar");
      apply(next);
      // The admin sidebar's visible sections depend on these flags (resolved
      // server-side in AdminShell's caps) — refresh so they show up immediately.
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-3">
      <ServiceToggle
        emoji="🛵"
        title="Domicilio"
        description="Carta pública en /pedido con carrito para pedidos a domicilio."
        enabled={delivery}
        loading={saving === "delivery"}
        onToggle={() => toggle("enable_delivery", delivery, setDelivery, "delivery")}
      />
      <ServiceToggle
        emoji="🍽️"
        title="Salón (mesas)"
        description="QR de mesas y las secciones Salón, Cocina, Caja, Reportes y Mesas en el menú."
        enabled={dinein}
        loading={saving === "dinein"}
        onToggle={() => toggle("enable_dinein", dinein, setDinein, "dinein")}
      />
    </div>
  );
}

function ServiceToggle({
  emoji,
  title,
  description,
  enabled,
  loading,
  onToggle,
}: {
  emoji: string;
  title: string;
  description: string;
  enabled: boolean;
  loading: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-token border border-border bg-surface p-4">
      <div>
        <p className="text-sm font-semibold">
          {emoji} {title}
        </p>
        <p className="text-xs text-muted">{description}</p>
      </div>
      <button
        onClick={onToggle}
        disabled={loading}
        aria-pressed={enabled}
        className={`h-7 w-12 shrink-0 rounded-full text-xs font-bold transition-colors disabled:opacity-50 ${
          enabled ? "bg-success text-white" : "bg-surface-2 text-muted"
        }`}
      >
        {enabled ? "ON" : "OFF"}
      </button>
    </div>
  );
}
