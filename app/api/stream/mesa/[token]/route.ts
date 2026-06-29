import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { getMesaData } from "@/lib/queries";
import { sseStream } from "@/lib/sse";

// SSE: live check for a customer at a table (public, keyed by QR token).
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");
  if (!tenantSlug) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

  // Validate the token resolves before opening the stream.
  const initial = await getMesaData(token, tenantSlug);
  if (!initial) return NextResponse.json({ error: "Mesa no encontrada" }, { status: 404 });

  return sseStream({
    signal: request.signal,
    fetchData: () => getMesaData(token, tenantSlug),
    intervalMs: 3000,
  });
}
