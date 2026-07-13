import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/restaurant";
import { getNotifications } from "@/lib/queries";
import { sseStream } from "@/lib/sse";

// SSE: the admin notifications bell — recent items + unread count, filtered to the
// caller's role. Staff only.
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return sseStream({
    signal: request.signal,
    fetchData: () => getNotifications(ctx.tenantId, ctx.role, ctx.userId),
  });
}
