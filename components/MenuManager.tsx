"use client";

import { useState } from "react";
import Image from "next/image";
import type { MenuItem } from "@/app/(tenant)/admin/carta/page";
import { Button, Dialog, Input, Textarea, Badge, EmptyState, useToast } from "@/components/ui";
import { formatMoney, toCents, fromCents, currencyDecimals } from "@/lib/currency";

const EMOJIS = ["🍔", "🍕", "🌮", "🌯", "🍟", "🥗", "🍜", "🥤", "🧃", "🍰", "🍦", "☕", "🫔", "🥙", "🍗"];

const EMPTY_FORM: Omit<MenuItem, "id" | "created_at"> = {
  name: "",
  description: "",
  price: 0,
  category: "General",
  emoji: "🍔",
  available: true,
  image_url: null,
  station: "kitchen",
};

export function MenuManager({
  initialItems,
  initialEnableBar,
  currency,
}: {
  initialItems: MenuItem[];
  initialEnableBar: boolean;
  currency: string;
}) {
  const [items, setItems] = useState<MenuItem[]>(initialItems);
  const [enableBar, setEnableBar] = useState(initialEnableBar);
  const [togglingBar, setTogglingBar] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [priceInput, setPriceInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const toast = useToast();

  async function toggleBar() {
    const next = !enableBar;
    setTogglingBar(true);
    try {
      const res = await fetch("/api/tenant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enable_bar: next }),
      });
      if (!res.ok) throw new Error("No se pudo cambiar el ajuste");
      setEnableBar(next);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setTogglingBar(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setPriceInput("");
    setShowForm(true);
  }

  function openEdit(item: MenuItem) {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? "",
      price: item.price,
      category: item.category,
      emoji: item.emoji,
      available: item.available,
      image_url: item.image_url,
      station: item.station,
    });
    setPriceInput(item.price ? String(fromCents(item.price)) : "");
    setShowForm(true);
  }

  async function saveItem() {
    const price = toCents(parseFloat(priceInput) || 0);
    if (!form.name || !price) return;
    setLoading(true);
    try {
      const body = {
        ...form,
        price,
        description: form.description || null,
        ...(editing ? { id: editing.id } : {}),
      };
      const res = await fetch("/api/menu", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (editing) setItems((prev) => prev.map((i) => (i.id === editing.id ? { ...i, ...data.item } : i)));
      else setItems((prev) => [...prev, data.item]);
      setShowForm(false);
      toast.success(editing ? "Producto actualizado" : "Producto creado");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const res = await fetch(`/api/menu?id=${deleting.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== deleting.id));
      toast.success("Producto eliminado");
    }
    setDeleting(null);
  }

  async function toggleAvailable(item: MenuItem) {
    const res = await fetch("/api/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, available: !item.available }),
    });
    const data = await res.json();
    if (res.ok) setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...data.item } : i)));
  }

  const categories = [...new Set(items.map((i) => i.category))];

  return (
    <>
      {/* La Barra toggle */}
      <div className="mb-4 flex items-center justify-between rounded-token border border-border bg-surface p-4">
        <div>
          <p className="text-sm font-semibold">🍹 La Barra</p>
          <p className="text-xs text-muted">Estación aparte para bebidas. Al activarla, cada producto se asigna a Cocina o Barra.</p>
        </div>
        <button
          onClick={toggleBar}
          disabled={togglingBar}
          aria-pressed={enableBar}
          className={`h-7 w-12 shrink-0 rounded-full text-xs font-bold transition-colors disabled:opacity-50 ${
            enableBar ? "bg-success text-white" : "bg-surface-2 text-muted"
          }`}
        >
          {enableBar ? "ON" : "OFF"}
        </button>
      </div>

      <div className="mb-4 flex justify-end">
        <Button onClick={openCreate}>+ Nuevo producto</Button>
      </div>

      {items.length === 0 ? (
        <EmptyState emoji="🍽️" title="Sin productos aún" description="Agrega el primero para construir tu carta." action={<Button onClick={openCreate}>+ Nuevo producto</Button>} />
      ) : (
        <div className="space-y-6">
          {categories.map((cat) => (
            <section key={cat}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">{cat}</h2>
              <div className="space-y-2">
                {items.filter((i) => i.category === cat).map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 rounded-token border p-3 transition-colors ${
                      item.available ? "border-border bg-surface" : "border-border bg-surface-2 opacity-60"
                    }`}
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-token border border-border bg-surface-2">
                      {item.image_url ? (
                        <Image src={item.image_url} alt={item.name} fill sizes="44px" className="object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-2xl">{item.emoji}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate font-medium">
                        {item.name}
                        {enableBar && item.station === "bar" && <Badge tone="primary">🍹 Barra</Badge>}
                      </p>
                      <p className="text-xs text-muted">{formatMoney(item.price, currency)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => toggleAvailable(item)}
                        aria-pressed={item.available}
                        className={`h-6 w-10 rounded-full text-xs font-bold transition-colors ${item.available ? "bg-success text-white" : "bg-surface-2 text-muted"}`}
                        title={item.available ? "Disponible (click para pausar)" : "Pausado (click para activar)"}
                      >
                        {item.available ? "ON" : "OFF"}
                      </button>
                      <button onClick={() => openEdit(item)} aria-label="Editar" className="px-2 text-sm text-muted hover:text-text">✏️</button>
                      <button onClick={() => setDeleting(item)} aria-label="Eliminar" className="px-2 text-sm text-muted hover:text-danger">🗑️</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Form dialog */}
      <Dialog
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? "Editar producto" : "Nuevo producto"}
        footer={
          <>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button loading={loading} disabled={!form.name || !parseFloat(priceInput)} onClick={saveItem}>Guardar</Button>
          </>
        }
      >
        <div className="space-y-4">
          <ImageField value={form.image_url} onChange={(image_url) => setForm((p) => ({ ...p, image_url }))} />

          <div>
            <label className="mb-2 block text-xs font-medium text-muted">Emoji {form.image_url && <span className="font-normal normal-case text-muted/70">(se usa si quitas la foto)</span>}</label>
            <div className="flex flex-wrap gap-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => setForm((p) => ({ ...p, emoji: e }))}
                  className={`rounded-token p-1 text-2xl ${form.emoji === e ? "bg-primary" : "bg-surface-2 hover:bg-border"}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          <Input label="Nombre" data-autofocus value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Hamburguesa clásica" />
          <Input label="Categoría" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} placeholder="Hamburguesas" />
          <Input
            label={`Precio (${currency})`}
            type="number"
            step={currencyDecimals(currency) === 0 ? "1" : "0.01"}
            min="0"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
            placeholder={currencyDecimals(currency) === 0 ? "33000" : "12.90"}
          />
          <Textarea label="Descripción (opcional)" rows={2} value={form.description ?? ""} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Con queso cheddar, lechuga y tomate" />

          {enableBar && (
            <div>
              <label className="mb-2 block text-xs font-medium text-muted">¿Dónde se prepara?</label>
              <div className="grid grid-cols-2 gap-2">
                {([{ value: "kitchen", label: "🍳 Cocina" }, { value: "bar", label: "🍹 Barra" }] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, station: opt.value }))}
                    className={`rounded-token border py-2.5 text-sm font-semibold transition-colors ${
                      form.station === opt.value ? "border-primary bg-primary/10 text-text" : "border-border bg-surface text-muted hover:text-text"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={form.available} onChange={(e) => setForm((p) => ({ ...p, available: e.target.checked }))} className="h-4 w-4 accent-primary" />
            Disponible en el menú
          </label>
        </div>
      </Dialog>

      {/* Delete confirm */}
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar producto"
        description={deleting ? `¿Eliminar "${deleting.name}" de la carta?` : ""}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="danger" onClick={confirmDelete}>Eliminar</Button>
          </>
        }
      />
    </>
  );
}

function ImageField({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  const [uploading, setUploading] = useState(false);
  const toast = useToast();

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
      toast.error(err instanceof Error ? err.message : "Error al subir");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-token border border-border bg-surface p-3">
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-token border border-border bg-surface-2">
        {value ? (
          <Image src={value} alt="Foto del producto" fill sizes="64px" className="object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-2xl">🖼️</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-text">Foto (opcional)</p>
        <p className="text-xs text-muted">Se muestra en la carta pública en vez del emoji.</p>
        <p className="mt-0.5 text-xs text-muted/80">Ideal: cuadrada (1:1), mínimo 800×800px, máx. 5&nbsp;MB.</p>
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
          <button type="button" onClick={() => onChange(null)} className="text-xs text-danger hover:underline">
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}
