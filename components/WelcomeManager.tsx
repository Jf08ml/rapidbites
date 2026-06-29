"use client";

import { useState } from "react";
import type { Tenant } from "@/lib/tenant";
import { Button, Input, Textarea, useToast } from "@/components/ui";

type WelcomeFields = Pick<
  Tenant,
  | "welcome_enabled"
  | "welcome_headline"
  | "welcome_subtitle"
  | "welcome_banner_url"
  | "welcome_hours"
  | "address"
  | "phone"
>;

export function WelcomeManager({ initial }: { initial: WelcomeFields }) {
  const [form, setForm] = useState<WelcomeFields>(initial);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  function set<K extends keyof WelcomeFields>(key: K, value: WelcomeFields[K]) {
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
      <label className="flex items-center justify-between rounded-token border border-border bg-surface p-4">
        <div>
          <p className="font-semibold">Mostrar página de bienvenida</p>
          <p className="text-xs text-muted">Si la desactivas, la raíz lleva directo a la carta (/pedido).</p>
        </div>
        <input type="checkbox" checked={form.welcome_enabled} onChange={(e) => set("welcome_enabled", e.target.checked)} className="h-5 w-5 accent-primary" />
      </label>

      <Input label="Título (hero)" hint="Por defecto: «Bienvenido a [tu negocio]»" value={form.welcome_headline ?? ""} onChange={(e) => set("welcome_headline", e.target.value)} placeholder="Las mejores hamburguesas de la ciudad" />
      <Textarea label="Descripción / eslogan" rows={2} value={form.welcome_subtitle ?? ""} onChange={(e) => set("welcome_subtitle", e.target.value)} placeholder="Ingredientes frescos, carne 100% de res y entrega rápida." />
      <Input label="Imagen de portada (URL)" hint="Pega la URL de una imagen, o usa Apariencia y marca para subir una portada." value={form.welcome_banner_url ?? ""} onChange={(e) => set("welcome_banner_url", e.target.value)} placeholder="https://…/portada.jpg" />
      <Input label="Horario de atención" value={form.welcome_hours ?? ""} onChange={(e) => set("welcome_hours", e.target.value)} placeholder="Lun–Dom 11:00 a 22:00" />
      <Input label="Dirección" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} placeholder="Cra 1 #2-34, Bogotá" />
      <Input label="Teléfono" type="tel" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="+57 300 000 0000" />

      <div className="flex items-center gap-4">
        <Button loading={saving} onClick={save}>Guardar cambios</Button>
        <a href="/" target="_blank" className="text-sm text-muted hover:text-text">Ver página ↗</a>
      </div>
    </div>
  );
}
