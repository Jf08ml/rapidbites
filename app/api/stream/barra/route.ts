import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/restaurant";
import { getStationTickets } from "@/lib/queries";
import { sseStream } from "@/lib/sse";

// SSE: live bar tickets (drinks station). Staff only.
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return sseStream({
    signal: request.signal,
    fetchData: () => getStationTickets(ctx.tenantId, "bar"),
  });
}
