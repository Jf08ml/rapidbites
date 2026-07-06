import { NextRequest, NextResponse } from "next/server";
import { redis, PUSH_SUBS_KEY } from "@/lib/redis";
import { sendPushNotification } from "@/lib/push";
import { sql } from "@/lib/db";
import { formatMoney } from "@/lib/currency";
import type webpush from "web-push";

// POST /api/push/notify — send push notification to all admin subscribers of a tenant
// Called internally from /api/orders after a new order is created
export async function POST(request: NextRequest) {
  const body = await request.json() as {
    tenantId: string;
    orderNumber: number;
    customerName: string;
    total: number;
  };

  const { tenantId, orderNumber, customerName, total } = body;
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId required" }, { status: 400 });
  }

  const key = PUSH_SUBS_KEY(tenantId);
  const stored = await redis.get<string>(key);
  if (!stored) {
    return NextResponse.json({ sent: 0 });
  }

  const subs: webpush.PushSubscription[] = typeof stored === "string"
    ? JSON.parse(stored)
    : (stored as webpush.PushSubscription[]);

  // Brand the notification with the tenant's name + icon (falls back to defaults).
  const brand = (
    await sql`SELECT name, pwa_icon_url, logo_url, currency FROM tenants WHERE id = ${tenantId} LIMIT 1`
  )[0] as { name: string; pwa_icon_url: string | null; logo_url: string | null; currency: string } | undefined;

  const payload = {
    title: brand ? `${brand.name} · Nuevo pedido #${orderNumber}` : `Nuevo pedido #${orderNumber}`,
    body: `Cliente: ${customerName} — ${formatMoney(total, brand?.currency ?? "COP")}`,
    url: "/admin/pedidos",
    icon: brand?.pwa_icon_url ?? brand?.logo_url ?? "/icons/icon-192.png",
  };

  // Send to all subscribers; collect stale/invalid ones for removal
  const staleEndpoints: string[] = [];
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await sendPushNotification(sub, payload);
      } catch {
        // 404/410 means subscription is expired or unregistered
        staleEndpoints.push(sub.endpoint);
      }
    })
  );

  // Clean up stale subscriptions
  if (staleEndpoints.length > 0) {
    const fresh = subs.filter((s) => !staleEndpoints.includes(s.endpoint));
    await redis.set(key, JSON.stringify(fresh), { ex: 60 * 60 * 24 * 90 });
  }

  return NextResponse.json({ sent: subs.length - staleEndpoints.length });
}
