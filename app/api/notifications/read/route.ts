import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireStaff } from "@/lib/restaurant";

// POST /api/notifications/read — marks the caller's notifications as read up through
// `readThrough` (the newest item's created_at the client actually fetched). Using
// GREATEST instead of a blind `now()` means a notification created in the split
// second between the client's last fetch and this call can never be silently
// swallowed as already-read.
//
// `readThrough` round-trips through JSON as a JS Date, which only has millisecond
// precision — but Postgres timestamps (and `notifications.created_at DEFAULT now()`)
// carry microseconds. Comparing the raw value would leave a row created earlier in
// the same millisecond (a very common case) looking newer than the truncated cursor,
// so it'd never actually clear. Nudging by 1ms covers that truncation with a race
// window too small to matter in practice.
export async function POST(request: NextRequest) {
  const ctx = await requireStaff();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { readThrough } = (await request.json().catch(() => ({}))) as { readThrough?: string };

  if (readThrough) {
    await pool.query(
      `UPDATE users SET notifications_read_at = GREATEST(notifications_read_at, $2::timestamptz + interval '1 millisecond') WHERE id = $1`,
      [ctx.userId, readThrough]
    );
  } else {
    await pool.query(`UPDATE users SET notifications_read_at = now() WHERE id = $1`, [ctx.userId]);
  }

  return NextResponse.json({ ok: true });
}
