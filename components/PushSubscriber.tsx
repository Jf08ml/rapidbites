"use client";

import { useEffect } from "react";

// Every /admin/* page.tsx remounts AdminShell (no shared layout), so this component
// mounts on every navigation — this flag makes the sync-existing-subscription POST
// fire only once per tab load instead of once per page visited.
let syncedThisSession = false;

export function PushSubscriber() {
  useEffect(() => {
    if (!("PushManager" in window) || !("serviceWorker" in navigator)) return;

    const vapidKey = process.env.NEXT_PUBLIC_VAPID_KEY;
    if (!vapidKey) return;

    async function subscribe() {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();

      if (existing) {
        // Already subscribed from a previous visit — re-send it once per tab load so
        // the server can (re)tag it with the caller's current role (see /api/push/subscribe).
        if (syncedThisSession) return;
        syncedThisSession = true;
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(existing),
        });
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey!),
      });

      syncedThisSession = true;
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription),
      });
    }

    subscribe().catch(console.error);
  }, []);

  return null;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer as ArrayBuffer;
}
