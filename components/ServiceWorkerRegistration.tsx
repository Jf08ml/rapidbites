"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

export function ServiceWorkerRegistration() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // The cache-first SW serves stale Turbopack chunks in dev (hashes change on
    // every rebuild → ChunkLoadError → reload loop). In dev, actively tear down
    // any previously-installed SW and its caches; only register in production.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
      if ("caches" in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
      }
      return;
    }

    // A controller already present before we register means this tab is handing
    // control to a NEW service worker replacing one that was already active — a
    // genuine update. No controller yet means this is the very first activation,
    // with no stale JS in memory to warn about.
    const hadController = !!navigator.serviceWorker.controller;

    navigator.serviceWorker.register("/sw.js").catch(console.error);

    function onControllerChange() {
      if (hadController) setUpdateAvailable(true);
    }
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  if (!updateAvailable) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-[70] flex justify-center px-4 pt-3">
      <div className="flex items-center gap-3 rounded-token border border-border bg-surface px-4 py-3 text-sm shadow-lg motion-safe:animate-[fadeInUp_.2s_ease]">
        <span className="text-text">Hay una nueva versión disponible.</span>
        <Button size="sm" onClick={() => window.location.reload()}>Recargar</Button>
        <button
          onClick={() => setUpdateAvailable(false)}
          aria-label="Descartar aviso"
          className="text-lg leading-none text-muted hover:text-text"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
