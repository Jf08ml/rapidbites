// Service Worker served as a dynamic route (same pattern as app/manifest.webmanifest/route.ts)
// instead of a static public/ file, so CACHE_NAME can embed a per-deploy version token —
// without this, the SW's own "delete old caches" cleanup in `activate` never had anything
// to delete, since the cache name never changed between deployments.
//
// IMPORTANT: this must stay a module-scope constant, evaluated once per server instance/build,
// NOT computed inside GET(). If it were per-request, every browser update-check would see
// different bytes and the SW would look "updated" on every poll, causing spurious reinstalls.
const CACHE_VERSION = process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now());

const SW_SCRIPT = `
// RapidBites Service Worker
// Handles: push notifications, cache-first for static assets, network-first for API

const CACHE_NAME = "rapidbites-${CACHE_VERSION}";
const STATIC_ASSETS = ["/", "/icons/icon-192.png", "/icons/icon-512.png"];

// ── Install: pre-cache static assets ──────────────────────────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// ── Activate: remove old caches ───────────────────────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch: cache-first for static, network-first for API ─────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Network-first for API routes and HTML navigation
  if (url.pathname.startsWith("/api/") || request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Cache successful navigations for offline fallback
          if (request.mode === "navigate" && res.ok) {
            caches.open(CACHE_NAME).then((cache) => cache.put(request, res.clone()));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res.ok && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"))) {
          caches.open(CACHE_NAME).then((cache) => cache.put(request, res.clone()));
        }
        return res;
      });
    })
  );
});

// ── Push: show notification even when app is closed ──────────────────────────
self.addEventListener("push", (event) => {
  let payload = { title: "RapidBites", body: "Nuevo pedido recibido", url: "/admin/pedidos" };

  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    vibrate: [200, 100, 200],
    data: { url: payload.url ?? "/admin/pedidos" },
    actions: [{ action: "open", title: "Ver pedido" }],
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// ── Notification click: open the relevant admin screen ───────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url ?? "/admin/pedidos";

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        // Focus existing window if already open
        for (const client of clientList) {
          if (client.url.includes(targetUrl) && "focus" in client) {
            return client.focus();
          }
        }
        // Open new window
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
  );
});
`.trimStart();

export async function GET() {
  return new Response(SW_SCRIPT, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
