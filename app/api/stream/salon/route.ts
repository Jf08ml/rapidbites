import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/restaurant";
import { getSalonData } from "@/lib/queries";
import { sseStream } from "@/lib/sse";

// SSE: live salon floor (tables + waiter calls). Staff only.
export async function GET(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return sseStream({
    signal: request.signal,
    fetchData: () => getSalonData(ctx.tenantId),
  });
}
