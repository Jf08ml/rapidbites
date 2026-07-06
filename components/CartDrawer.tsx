"use client";

import { useState } from "react";
import type { CartItem } from "@/components/TenantMenu";
import { Button, fieldClass, useToast } from "@/components/ui";
import { formatMoney } from "@/lib/currency";

interface CartDrawerProps {
  cart: CartItem[];
  open: boolean;
  onClose: () => void;
  onUpdate: (cart: CartItem[]) => void;
  currency: string;
}

export function CartDrawer({ cart, open, onClose, onUpdate, currency }: CartDrawerProps) {
  const money = (cents: number) => formatMoney(cents, currency);
  const [step, setStep] = useState<"cart" | "checkout" | "success">("cart");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "" });
  const [orderNum, setOrderNum] = useState<number | null>(null);
  const toast = useToast();

  const total = cart.reduce((s, c) => s + c.price * c.quantity, 0);

  function updateQty(id: string, delta: number) {
    onUpdate(
      cart.map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c)).filter((c) => c.quantity > 0)
    );
  }

  async function submitOrder() {
    if (!form.name || !form.phone || !form.address) return;
    setLoading(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.name,
          customerPhone: form.phone,
          customerAddress: form.address,
          items: cart.map((c) => ({ id: c.id, name: c.name, price: c.price, quantity: c.quantity, emoji: c.emoji })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setOrderNum(data.order.order_number);
      setStep("success");
      onUpdate([]);
    } catch (err) {
      toast.error("Error al enviar pedido: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    if (step === "success") {
      setStep("cart");
      setForm({ name: "", phone: "", address: "" });
      setOrderNum(null);
    }
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative ml-auto flex h-full w-full max-w-md flex-col bg-surface text-text shadow-2xl motion-safe:animate-[slideInRight_.2s_ease]">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-bold">
            {step === "cart" && "Tu pedido"}
            {step === "checkout" && "Datos de entrega"}
            {step === "success" && "¡Pedido enviado!"}
          </h2>
          <button onClick={handleClose} aria-label="Cerrar" className="text-2xl leading-none text-muted hover:text-text">
            &times;
          </button>
        </div>

        {/* Cart step */}
        {step === "cart" && (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              {cart.length === 0 && <p className="py-12 text-center text-muted">Tu carrito está vacío</p>}
              {cart.map((item) => (
                <div key={item.id} className="flex items-center gap-3 rounded-token bg-surface-2 p-3">
                  <span className="text-2xl">{item.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-muted">{money(item.price)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => updateQty(item.id, -1)} className="h-7 w-7 rounded-full bg-surface text-sm hover:bg-border">−</button>
                    <span className="w-5 text-center text-sm">{item.quantity}</span>
                    <button onClick={() => updateQty(item.id, 1)} className="h-7 w-7 rounded-full bg-primary text-sm text-on-primary hover:opacity-90">+</button>
                  </div>
                </div>
              ))}
            </div>
            {cart.length > 0 && (
              <div className="border-t border-border px-6 py-4">
                <div className="mb-4 flex justify-between text-lg font-bold">
                  <span>Total</span>
                  <span className="text-primary">{money(total)}</span>
                </div>
                <Button fullWidth onClick={() => setStep("checkout")}>Continuar con el pedido →</Button>
              </div>
            )}
          </>
        )}

        {/* Checkout step */}
        {step === "checkout" && (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <p className="text-sm text-muted">
                Total: <span className="font-bold text-primary">{money(total)}</span>
              </p>
              {(["name", "phone", "address"] as const).map((field) => (
                <div key={field}>
                  <label className="mb-1 block text-sm font-medium text-text">
                    {field === "name" ? "Tu nombre" : field === "phone" ? "Teléfono" : "Dirección de entrega"}
                  </label>
                  <input
                    type={field === "phone" ? "tel" : "text"}
                    value={form[field]}
                    onChange={(e) => setForm((p) => ({ ...p, [field]: e.target.value }))}
                    placeholder={field === "name" ? "Juan Pérez" : field === "phone" ? "+57 300 000 0000" : "Calle 123 #45-67, Bogotá"}
                    className={fieldClass}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-3 border-t border-border px-6 py-4">
              <Button variant="outline" fullWidth onClick={() => setStep("cart")}>← Volver</Button>
              <Button
                fullWidth
                loading={loading}
                disabled={!form.name || !form.phone || !form.address}
                onClick={submitOrder}
              >
                Confirmar pedido
              </Button>
            </div>
          </>
        )}

        {/* Success step */}
        {step === "success" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <div className="text-6xl">✅</div>
            <h3 className="text-2xl font-bold">¡Pedido #{orderNum} enviado!</h3>
            <p className="text-muted">El restaurante ha recibido tu pedido y lo está preparando.</p>
            <Button className="mt-6" onClick={handleClose}>Volver al menú</Button>
          </div>
        )}
      </div>
    </div>
  );
}
