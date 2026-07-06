"use client";

import { useState } from "react";
import Link from "next/link";
import type { Tenant } from "@/lib/tenant";
import { CartDrawer } from "@/components/CartDrawer";
import { formatMoney } from "@/lib/currency";

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  image_url: string | null;
}

export interface CartItem extends MenuItem {
  quantity: number;
}

interface TenantMenuProps {
  tenant: Tenant;
  items: MenuItem[];
}

export function TenantMenu({ tenant, items }: TenantMenuProps) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const categories = [...new Set(items.map((i) => i.category))];

  function addToCart(item: MenuItem) {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) => (c.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  }

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <>
      <div className="min-h-screen bg-bg text-text">
        {/* Header */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface/95 px-4 py-3 backdrop-blur">
          <Link href="/" aria-label={`Inicio de ${tenant.name}`} className="flex items-center gap-3 rounded-token transition-opacity hover:opacity-80">
            {tenant.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={tenant.logo_url} alt={tenant.name} className="h-9 w-9 rounded-token object-cover" />
            )}
            <span className="text-lg font-bold">{tenant.name}</span>
          </Link>
          <button
            onClick={() => setCartOpen(true)}
            aria-label={`Ver carrito (${cartCount})`}
            className="relative rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            🛒 {cartCount > 0 && <span className="ml-1">({cartCount})</span>}
          </button>
        </header>

        {/* Menu */}
        <main className="mx-auto max-w-2xl space-y-8 px-4 py-6">
          {items.length === 0 && (
            <p className="py-16 text-center text-muted">El menú está vacío por ahora.</p>
          )}

          {categories.map((cat) => (
            <section key={cat}>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{cat}</h2>
              <div className="space-y-3">
                {items
                  .filter((i) => i.category === cat)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-4 rounded-token border border-border bg-surface p-4"
                    >
                      <span className="shrink-0 text-3xl">{item.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-text">{item.name}</p>
                        {item.description && (
                          <p className="line-clamp-2 text-sm text-muted">{item.description}</p>
                        )}
                        <p className="mt-1 font-bold text-primary">{formatMoney(item.price, tenant.currency)}</p>
                      </div>
                      <button
                        onClick={() => addToCart(item)}
                        className="shrink-0 rounded-token bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
                      >
                        Agregar
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          ))}
        </main>
      </div>

      <CartDrawer cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} onUpdate={setCart} currency={tenant.currency} />
    </>
  );
}
