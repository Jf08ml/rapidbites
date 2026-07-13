import { after } from "next/server";
import webpush from "web-push";
import { redis, PUSH_SUBS_KEY } from "@/lib/redis";
import { sql } from "@/lib/db";
import type { Role } from "@/lib/roles";

webpush.setVapidDetails(
  process.env.VAPID_EMAIL!,
  process.env.NEXT_PUBLIC_VAPID_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
}

// A stored subscriber: tagged with the role it was captured under, so a send can be
// targeted (e.g. only waiters + admins). `role` is absent on entries saved before this
// tagging existed — treated as visible to every targeted send so nobody silently stops
// getting notified just because their tab hasn't re-synced yet (see PushSubscriber.tsx).
export interface StoredSubscriber {
  role?: Role;
  sub: webpush.PushSubscription;
}

export async function readSubscribers(tenantId: string): Promise<StoredSubscriber[]> {
  const stored = await redis.get<string>(PUSH_SUBS_KEY(tenantId));
  if (!stored) return [];
  const parsed = typeof stored === "string" ? JSON.parse(stored) : stored;
  // Legacy shape: a flat array of raw PushSubscription objects (no role tagging yet).
  return (parsed as unknown[]).map((entry) =>
    entry && typeof entry === "object" && "sub" in (entry as object)
      ? (entry as StoredSubscriber)
      : { sub: entry as webpush.PushSubscription }
  );
}

// Sends a push notification to a tenant's staff, optionally restricted to a set of
// roles (role-less legacy entries always match), AND persists it for the in-app
// notifications bell. Fire-and-forget from the caller's point of view — wrapped in
// `after()` so Vercel keeps the function alive long enough to finish even though the
// HTTP response has already gone out, without ever making the caller's request wait
// on (or fail because of) either the push send or the DB write.
export function notifyTenant(tenantId: string, payload: PushPayload, roles?: Role[]): void {
  after(async () => {
    // Persisted unconditionally — independent of whether anyone has push enabled,
    // since the whole point of the bell is to work even without push permission.
    // Stores the plain title/body (no tenant-name prefix — the bell already lives
    // inside that tenant's own dashboard, unlike the push notification below).
    try {
      await sql`
        INSERT INTO notifications (tenant_id, title, body, url, roles)
        VALUES (${tenantId}, ${payload.title}, ${payload.body ?? null}, ${payload.url ?? null}, ${roles ?? null})
      `;
    } catch (err) {
      console.error("notifyTenant: failed to persist notification:", err);
    }

    try {
      const subscribers = await readSubscribers(tenantId);
      const targeted = roles ? subscribers.filter((s) => !s.role || roles.includes(s.role)) : subscribers;
      if (targeted.length === 0) return;

      const brand = (
        await sql`SELECT name, pwa_icon_url, logo_url FROM tenants WHERE id = ${tenantId} LIMIT 1`
      )[0] as { name: string; pwa_icon_url: string | null; logo_url: string | null } | undefined;

      const body = JSON.stringify({
        title: brand ? `${brand.name} · ${payload.title}` : payload.title,
        body: payload.body,
        url: payload.url,
        icon: payload.icon ?? brand?.pwa_icon_url ?? brand?.logo_url ?? "/icons/icon-192.png",
      });

      const staleEndpoints = new Set<string>();
      await Promise.all(
        targeted.map(async ({ sub }) => {
          try {
            await webpush.sendNotification(sub, body);
          } catch {
            // 404/410 means the subscription is expired or unregistered
            staleEndpoints.add(sub.endpoint);
          }
        })
      );

      if (staleEndpoints.size > 0) {
        const fresh = subscribers.filter((s) => !staleEndpoints.has(s.sub.endpoint));
        await redis.set(PUSH_SUBS_KEY(tenantId), JSON.stringify(fresh), { ex: 60 * 60 * 24 * 90 });
      }
    } catch (err) {
      console.error("notifyTenant: push send failed:", err);
    }
  });
}
