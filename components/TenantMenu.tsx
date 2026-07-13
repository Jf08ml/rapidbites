"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Tenant } from "@/lib/tenant";
import { CartDrawer } from "@/components/CartDrawer";
import { MenuItemGrid } from "@/components/MenuItemGrid";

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

  function adjust(id: string, delta: number) {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === id);
      if (!existing) {
        if (delta <= 0) return prev;
        const item = items.find((i) => i.id === id);
        return item ? [...prev, { ...item, quantity: 1 }] : prev;
      }
      const quantity = existing.quantity + delta;
      if (quantity <= 0) return prev.filter((c) => c.id !== id);
      return prev.map((c) => (c.id === id ? { ...c, quantity } : c));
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
              <Image src={tenant.logo_url} alt={tenant.name} width={36} height={36} className="h-9 w-9 rounded-token object-cover" />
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
        <main className="mx-auto max-w-2xl px-4 py-6">
          {items.length === 0 ? (
            <p className="py-16 text-center text-muted">El menú está vacío por ahora.</p>
          ) : (
            <MenuItemGrid
              items={items}
              currency={tenant.currency}
              quantityOf={(id) => cart.find((c) => c.id === id)?.quantity ?? 0}
              onAdd={(item) => adjust(item.id, 1)}
              onAdjust={adjust}
            />
          )}
        </main>
      </div>

      <CartDrawer cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} onUpdate={setCart} currency={tenant.currency} />
    </>
  );
}
