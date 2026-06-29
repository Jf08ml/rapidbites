"use client";

import { useEffect, useState } from "react";

// Toggles light/dark by flipping the `.dark` class on <html> and persisting the
// choice in a `theme` cookie (read back server-side in app/layout.tsx → no flash).
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [mode, setMode] = useState<"light" | "dark">("dark");

  useEffect(() => {
    // Sync the icon with the server-rendered <html> class after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  function toggle() {
    const next = mode === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.cookie = `theme=${next};path=/;max-age=31536000;samesite=lax`;
    setMode(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mode === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={mode === "dark" ? "Modo claro" : "Modo oscuro"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-token border border-border bg-surface text-muted transition-colors hover:text-text ${className}`}
    >
      {mode === "dark" ? "☀️" : "🌙"}
    </button>
  );
}
