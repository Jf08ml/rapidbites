"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { canAccess, ROLE_LABELS } from "@/lib/roles";
import { cn, Badge } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoutButton } from "@/components/LogoutButton";
import { PushSubscriber } from "@/components/PushSubscriber";
import { NotificationsBell } from "@/components/admin/NotificationsBell";

export interface ShellCaps {
  delivery: boolean;
  dinein: boolean;
  bar: boolean;
}

interface NavItem {
  href: string;
  label: string;
  icon: string;
  show: (c: ShellCaps) => boolean;
}

const NAV: NavItem[] = [
  { href: "/admin", label: "Inicio", icon: "🏠", show: () => true },
  { href: "/admin/pedidos", label: "Pedidos", icon: "📋", show: (c) => c.delivery },
  { href: "/admin/salon", label: "Salón", icon: "🛎️", show: (c) => c.dinein },
  { href: "/admin/cocina", label: "Cocina", icon: "🍳", show: (c) => c.dinein },
  { href: "/admin/barra", label: "Barra", icon: "🍹", show: (c) => c.dinein && c.bar },
  { href: "/admin/caja", label: "Caja", icon: "💵", show: (c) => c.dinein },
  { href: "/admin/reportes", label: "Reportes", icon: "📊", show: (c) => c.dinein },
  { href: "/admin/mesas", label: "Mesas", icon: "🪑", show: (c) => c.dinein },
  { href: "/admin/carta", label: "Carta", icon: "🍽️", show: () => true },
  { href: "/admin/historial", label: "Historial", icon: "📜", show: (c) => c.delivery || c.dinein },
  { href: "/admin/configuracion", label: "Configuración", icon: "⚙️", show: () => true },
];

export function AdminShell({
  tenantName,
  logoUrl,
  role,
  email,
  caps,
  allowToggle,
  title,
  children,
}: {
  tenantName: string;
  logoUrl: string | null;
  role: string;
  email: string;
  caps: ShellCaps;
  allowToggle: boolean;
  title: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const items = NAV.filter((i) => i.show(caps) && canAccess(role, i.href));

  const nav = (
    <nav className="space-y-1">
      {items.map((i) => {
        const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-token px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-primary/15 text-primary" : "text-muted hover:bg-surface-2 hover:text-text"
            )}
          >
            <span className="text-base" aria-hidden>{i.icon}</span>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/admin" className="flex items-center gap-2 px-3 py-1" onClick={() => setOpen(false)}>
      {logoUrl ? (
        <Image src={logoUrl} alt={tenantName} width={32} height={32} className="h-8 w-8 rounded-token object-cover" />
      ) : (
        <span className="flex h-8 w-8 items-center justify-center rounded-token bg-primary text-on-primary">🍔</span>
      )}
      <span className="truncate font-bold text-text">{tenantName}</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-bg text-text">
      <PushSubscriber />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-border bg-surface lg:flex">
        <div className="border-b border-border py-3">{brand}</div>
        <div className="flex-1 overflow-y-auto p-3">{nav}</div>
        <div className="border-t border-border p-3 text-xs text-muted">
          <p className="truncate">{email}</p>
          <Badge tone="primary" className="mt-1">{ROLE_LABELS[role] ?? role}</Badge>
        </div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <aside
            className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-border bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-border py-3">{brand}</div>
            <div className="flex-1 overflow-y-auto p-3">{nav}</div>
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur">
          <button
            onClick={() => setOpen(true)}
            aria-label="Abrir menú"
            className="rounded-token border border-border px-2.5 py-1.5 text-muted hover:text-text lg:hidden"
          >
            ☰
          </button>
          <h1 className="truncate text-lg font-bold">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
            {allowToggle && <ThemeToggle />}
            <LogoutButton />
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      </div>
    </div>
  );
}
