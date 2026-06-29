import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { redis, PUSH_SUBS_KEY } from "@/lib/redis";
import { sql } from "@/lib/db";
import type webpush from "web-push";

// POST /api/push/subscribe — save browser PushSubscription for the tenant admin
export async function POST(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const subscription = await request.json() as webpush.PushSubscription;

  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return NextResponse.json({ error: "Invalid subscription object" }, { status: 400 });
  }

  // Resolve tenant id
  const rows = await sql`SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1`;
  const tenantId = (rows[0] as { id: string } | undefined)?.id;
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const key = PUSH_SUBS_KEY(tenantId);

  // Read existing subscriptions, deduplicate by endpoint, then persist
  const existing = await redis.get<string>(key);
  let subs: webpush.PushSubscription[] = [];
  if (existing) {
    subs = typeof existing === "string" ? JSON.parse(existing) : (existing as webpush.PushSubscription[]);
  }

  const filtered = subs.filter((s) => s.endpoint !== subscription.endpoint);
  filtered.push(subscription);

  // TTL 90 days — subscriptions auto-expire if browser never reconnects
  await redis.set(key, JSON.stringify(filtered), { ex: 60 * 60 * 24 * 90 });

  return NextResponse.json({ ok: true });
}

// DELETE /api/push/subscribe — unsubscribe (e.g. when admin logs out)
export async function DELETE(request: NextRequest) {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  const { endpoint } = await request.json() as { endpoint: string };
  if (!endpoint) {
    return NextResponse.json({ error: "endpoint is required" }, { status: 400 });
  }

  const rows = await sql`SELECT id FROM tenants WHERE slug = ${tenantSlug} LIMIT 1`;
  const tenantId = (rows[0] as { id: string } | undefined)?.id;
  if (!tenantId) return NextResponse.json({ ok: true });

  const key = PUSH_SUBS_KEY(tenantId);
  const existing = await redis.get<string>(key);
  if (existing) {
    const subs: webpush.PushSubscription[] = typeof existing === "string"
      ? JSON.parse(existing)
      : (existing as webpush.PushSubscription[]);
    const filtered = subs.filter((s) => s.endpoint !== endpoint);
    await redis.set(key, JSON.stringify(filtered), { ex: 60 * 60 * 24 * 90 });
  }

  return NextResponse.json({ ok: true });
}
