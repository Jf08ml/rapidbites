"use client";

import { useState } from "react";
import type { Tenant } from "@/lib/tenant";
import { CURRENCIES, TIMEZONES } from "@/lib/currency";
import { Button, Select, useToast } from "@/components/ui";

type RegionalFields = Pick<Tenant, "currency" | "timezone">;

export function RegionalManager({ initial }: { initial: RegionalFields }) {
  const [form, setForm] = useState<RegionalFields>(initial);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  function set<K extends keyof RegionalFields>(key: K, value: RegionalFields[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/tenant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "No se pudo guardar");
      toast.success("Cambios guardados");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Select
        label="Moneda"
        hint="Se usa para formatear todos los precios y totales de la app."
        value={form.currency}
        onChange={(e) => set("currency", e.target.value)}
      >
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>{c.label}</option>
        ))}
      </Select>

      <Select
        label="Zona horaria"
        hint="Se usa para mostrar horas y fechas (turnos, pedidos, reportes)."
        value={form.timezone}
        onChange={(e) => set("timezone", e.target.value)}
      >
        {TIMEZONES.map((t) => (
          <option key={t.value} value={t.value}>{t.label}</option>
        ))}
      </Select>

      <Button loading={saving} onClick={save}>Guardar cambios</Button>
    </div>
  );
}
