"use client";

import { useState } from "react";
import Image from "next/image";
import { Button, Dialog } from "@/components/ui";
import { formatMoney } from "@/lib/currency";

// Shared menu presentation for /pedido and /mesa: a photo-first card grid (2+ per
// row, works on any screen) with an info-modal for the full description — used
// instead of a plain list so items with photos actually get to show them off.
export interface MenuGridItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  emoji: string;
  image_url?: string | null;
}

interface MenuItemGridProps {
  items: MenuGridItem[];
  currency: string;
  quantityOf: (id: string) => number;
  onAdd: (item: MenuGridItem) => void;
  onAdjust: (id: string, delta: number) => void;
}

export function MenuItemGrid({ items, currency, quantityOf, onAdd, onAdjust }: MenuItemGridProps) {
  const [detail, setDetail] = useState<MenuGridItem | null>(null);
  const money = (cents: number) => formatMoney(cents, currency);
  const categories = [...new Set(items.map((i) => i.category))];

  return (
    <div className="space-y-8">
      {categories.map((cat) => (
        <section key={cat}>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{cat}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items
              .filter((i) => i.category === cat)
              .map((item) => (
                <MenuCard
                  key={item.id}
                  item={item}
                  money={money}
                  quantity={quantityOf(item.id)}
                  onOpen={() => setDetail(item)}
                  onAdd={() => onAdd(item)}
                  onAdjust={(delta) => onAdjust(item.id, delta)}
                />
              ))}
          </div>
        </section>
      ))}

      <Dialog open={!!detail} onClose={() => setDetail(null)} title={detail?.name} size="sm">
        {detail && (
          <div className="space-y-4">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-token bg-surface-2">
              {detail.image_url ? (
                <Image src={detail.image_url} alt={detail.name} fill sizes="(max-width: 640px) 100vw, 28rem" className="object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-6xl">{detail.emoji}</span>
              )}
            </div>
            {detail.description && <p className="text-sm text-muted">{detail.description}</p>}
            <p className="text-xl font-extrabold text-primary">{money(detail.price)}</p>
            <AddControl
              quantity={quantityOf(detail.id)}
              onAdd={() => onAdd(detail)}
              onAdjust={(delta) => onAdjust(detail.id, delta)}
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}

function MenuCard({
  item,
  money,
  quantity,
  onOpen,
  onAdd,
  onAdjust,
}: {
  item: MenuGridItem;
  money: (cents: number) => string;
  quantity: number;
  onOpen: () => void;
  onAdd: () => void;
  onAdjust: (delta: number) => void;
}) {
  return (
    <div className="overflow-hidden rounded-token border border-border bg-surface">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Ver detalle de ${item.name}`}
        className="relative block aspect-square w-full bg-surface-2"
      >
        {item.image_url ? (
          <Image src={item.image_url} alt={item.name} fill sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, 25vw" className="object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-4xl">{item.emoji}</span>
        )}
        {item.description && (
          <span className="absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-bg/80 text-[11px] font-bold text-muted backdrop-blur">
            i
          </span>
        )}
      </button>

      <div className="space-y-1.5 p-2.5">
        <p className="line-clamp-2 min-h-[2.25em] text-sm font-semibold leading-tight text-text">{item.name}</p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-primary">{money(item.price)}</span>
          {quantity > 0 ? (
            <div className="flex items-center gap-1.5">
              <button onClick={() => onAdjust(-1)} aria-label="Quitar uno" className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 text-sm font-bold hover:bg-border">−</button>
              <span className="w-4 text-center text-sm font-semibold tabular-nums">{quantity}</span>
              <button onClick={() => onAdjust(1)} aria-label="Agregar uno" className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary hover:opacity-90">+</button>
            </div>
          ) : (
            <button onClick={onAdd} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-on-primary hover:opacity-90">
              Agregar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AddControl({ quantity, onAdd, onAdjust }: { quantity: number; onAdd: () => void; onAdjust: (delta: number) => void }) {
  if (quantity === 0) {
    return <Button fullWidth onClick={onAdd}>Agregar</Button>;
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-token border border-border p-1.5">
      <button onClick={() => onAdjust(-1)} aria-label="Quitar uno" className="flex h-9 w-9 items-center justify-center rounded-token bg-surface-2 text-lg font-bold hover:bg-border">−</button>
      <span className="text-base font-bold tabular-nums">{quantity}</span>
      <button onClick={() => onAdjust(1)} aria-label="Agregar uno" className="flex h-9 w-9 items-center justify-center rounded-token bg-primary text-lg font-bold text-on-primary hover:opacity-90">+</button>
    </div>
  );
}
