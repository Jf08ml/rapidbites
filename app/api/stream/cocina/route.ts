import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/restaurant";
import { getKitchenTickets } from "@/lib/queries";
import { sseStream } from "@/lib/sse";

// SSE: live kitchen tickets. Staff only.
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return sseStream({
    signal: request.signal,
    fetchData: () => getKitchenTickets(ctx.tenantId),
  });
}
