import { NextRequest, NextResponse } from "next/server";
import { redis, PUSH_SUBS_KEY } from "@/lib/redis";
import { requireStaff } from "@/lib/restaurant";
import { readSubscribers, type StoredSubscriber } from "@/lib/push";
import type webpush from "web-push";

// POST /api/push/subscribe — save the caller's browser PushSubscription, tagged with
// their staff role (used to target sends — see lib/push.ts's notifyTenant)
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const subscription = await request.json() as webpush.PushSubscription;

  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return NextResponse.json({ error: "Invalid subscription object" }, { status: 400 });
  }

  const key = PUSH_SUBS_KEY(ctx.tenantId);
  const existing = await readSubscribers(ctx.tenantId);
  const filtered = existing.filter((s) => s.sub.endpoint !== subscription.endpoint);
  filtered.push({ role: ctx.role as StoredSubscriber["role"], sub: subscription });

  // TTL 90 days — subscriptions auto-expire if the browser never reconnects
  await redis.set(key, JSON.stringify(filtered), { ex: 60 * 60 * 24 * 90 });

  return NextResponse.json({ ok: true });
}

// DELETE /api/push/subscribe — unsubscribe (e.g. when staff logs out)
export async function DELETE(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { endpoint } = await request.json() as { endpoint: string };
  if (!endpoint) {
    return NextResponse.json({ error: "endpoint is required" }, { status: 400 });
  }

  const key = PUSH_SUBS_KEY(ctx.tenantId);
  const existing = await readSubscribers(ctx.tenantId);
  const filtered = existing.filter((s) => s.sub.endpoint !== endpoint);
  await redis.set(key, JSON.stringify(filtered), { ex: 60 * 60 * 24 * 90 });

  return NextResponse.json({ ok: true });
}
