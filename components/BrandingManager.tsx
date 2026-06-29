"use client";

import { useState } from "react";
import { BRAND_FONTS, RADIUS_SCALE, BUTTON_STYLES, onColor, brandFontKey } from "@/lib/branding";

interface Branding {
  logo_url: string | null;
  logo_dark_url: string | null;
  logo_horizontal_url: string | null;
  favicon_url: string | null;
  pwa_icon_url: string | null;
  cover_image_url: string | null;
  login_image_url: string | null;
  brand_primary: string | null;
  brand_secondary: string | null;
  brand_success: string | null;
  brand_warning: string | null;
  brand_danger: string | null;
  brand_info: string | null;
  brand_bg: string | null;
  brand_surface: string | null;
  brand_text: string | null;
  brand_muted: string | null;
  brand_font: string | null;
  brand_radius: string | null;
  brand_button_style: string | null;
  default_theme: string | null;
  allow_theme_toggle: boolean;
}

const COLORS: { key: keyof Branding; label: string; cssVar: string }[] = [
  { key: "brand_primary", label: "Primario", cssVar: "--primary" },
  { key: "brand_secondary", label: "Secundario", cssVar: "--secondary" },
  { key: "brand_success", label: "Éxito", cssVar: "--success" },
  { key: "brand_warning", label: "Advertencia", cssVar: "--warning" },
  { key: "brand_danger", label: "Error", cssVar: "--danger" },
  { key: "brand_info", label: "Información", cssVar: "--info" },
];

const IMAGES: { key: keyof Branding; label: string; hint: string }[] = [
  { key: "logo_url", label: "Logo principal", hint: "Se muestra en la cabecera y el menú." },
  { key: "pwa_icon_url", label: "Icono PWA / app", hint: "Icono al instalar la app (cuadrado, 512px)." },
  { key: "favicon_url", label: "Favicon", hint: "Icono de la pestaña del navegador." },
  { key: "cover_image_url", label: "Portada (landing)", hint: "Banner de la página de bienvenida." },
  { key: "login_image_url", label: "Imagen de login", hint: "Opcional, decora la pantalla de acceso." },
];

const css = (name: string, value: string) =>
  document.documentElement.style.setProperty(name, value);

export function BrandingManager({ initial }: { initial: Branding }) {
  const [form, setForm] = useState<Branding>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function set<K extends keyof Branding>(key: K, value: Branding[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setMsg(null);
  }

  function setColor(key: keyof Branding, cssVar: string, value: string) {
    set(key, value as Branding[keyof Branding]);
    css(cssVar, value); // live preview
    if (cssVar === "--primary") css("--on-primary", onColor(value));
    if (cssVar === "--secondary") css("--on-secondary", onColor(value));
  }

  function setFont(value: string) {
    set("brand_font", value);
    css("--font-active", `var(${BRAND_FONTS[brandFontKey(value)].varName})`);
  }

  function setRadius(value: string) {
    set("brand_radius", value);
    if (RADIUS_SCALE[value]) css("--radius", RADIUS_SCALE[value]);
  }

  function setMode(value: string) {
    set("default_theme", value);
    document.documentElement.classList.toggle("dark", value === "dark");
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/tenant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "No se pudo guardar");
      setMsg({ ok: true, text: "Branding guardado ✓ Recarga para ver la PWA actualizada." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Imágenes */}
      <Section title="Logos e imágenes">
        <div className="space-y-4">
          {IMAGES.map((img) => (
            <ImageField
              key={img.key}
              label={img.label}
              hint={img.hint}
              value={form[img.key] as string | null}
              onChange={(url) => set(img.key, url as Branding[keyof Branding])}
            />
          ))}
        </div>
      </Section>

      {/* Colores */}
      <Section title="Colores">
        <div className="grid gap-3 sm:grid-cols-2">
          {COLORS.map((c) => (
            <div key={c.key} className="flex items-center gap-3 rounded-token border border-border bg-surface p-3">
              <input
                type="color"
                value={(form[c.key] as string) || "#000000"}
                onChange={(e) => setColor(c.key, c.cssVar, e.target.value)}
                className="h-9 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent"
                aria-label={c.label}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text">{c.label}</p>
                <input
                  type="text"
                  value={(form[c.key] as string) || ""}
                  onChange={(e) => setColor(c.key, c.cssVar, e.target.value)}
                  className="w-full bg-transparent text-xs text-muted focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Tipografía y forma */}
      <Section title="Tipografía y forma">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Fuente">
            <select value={brandFontKey(form.brand_font)} onChange={(e) => setFont(e.target.value)} className={selectClass}>
              {Object.entries(BRAND_FONTS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Radio de bordes">
            <select value={form.brand_radius ?? "lg"} onChange={(e) => setRadius(e.target.value)} className={selectClass}>
              {Object.keys(RADIUS_SCALE).map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </Field>
          <Field label="Estilo de botón">
            <select value={form.brand_button_style ?? "solid"} onChange={(e) => set("brand_button_style", e.target.value)} className={selectClass}>
              {BUTTON_STYLES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      {/* Modo */}
      <Section title="Modo de color">
        <div className="flex flex-wrap items-center gap-4">
          <Field label="Modo por defecto">
            <select value={form.default_theme ?? "dark"} onChange={(e) => setMode(e.target.value)} className={selectClass}>
              <option value="dark">Oscuro</option>
              <option value="light">Claro</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={form.allow_theme_toggle}
              onChange={(e) => set("allow_theme_toggle", e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Permitir que el usuario cambie de modo
          </label>
        </div>
      </Section>

      {/* Save */}
      <div className="flex items-center gap-4">
        <button
          onClick={save}
          disabled={saving}
          className="rounded-token bg-primary px-6 py-3 font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Guardando…" : "Guardar branding"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

const selectClass =
  "w-full rounded-token border border-border bg-surface px-3 py-2.5 text-sm text-text focus:border-primary focus:outline-none";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-text">{label}</label>
      {children}
    </div>
  );
}

function ImageField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al subir");
      onChange(data.url);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al subir");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-token border border-border bg-surface p-3">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-token border border-border bg-surface-2">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={label} className="h-full w-full object-contain" />
        ) : (
          <span className="text-lg text-muted">🖼️</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-text">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <label className="cursor-pointer rounded-token border border-border px-3 py-1.5 text-center text-xs text-text hover:border-primary">
          {uploading ? "…" : value ? "Cambiar" : "Subir"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        {value && (
          <button onClick={() => onChange(null)} className="text-xs text-danger hover:underline">
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}
