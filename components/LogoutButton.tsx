"use client";

import { signOutAction } from "@/app/actions";

// "Cerrar sesión" form usable in any /admin header or the admin shell.
export function LogoutButton({ className = "" }: { className?: string }) {
  return (
    <form action={signOutAction} className={className}>
      <button className="rounded-token border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:text-text">
        Cerrar sesión
      </button>
    </form>
  );
}
