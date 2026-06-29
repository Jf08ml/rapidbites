import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireSuperadmin } from "@/lib/restaurant";
import { hashPassword, isStrongEnough } from "@/lib/password";

// POST /api/superadmin/reset-password — set a new password for any tenant user
// (superadmin only; NOT tenant-scoped, so the userId is trusted from the panel).
export async function POST(request: NextRequest) {
  const sa = await requireSuperadmin();
  if (!sa) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { userId, password } = (await request.json()) as {
    userId?: string;
    password?: string;
  };
  if (!userId) return NextResponse.json({ error: "userId requerido" }, { status: 400 });
  if (!isStrongEnough(password ?? "")) {
    return NextResponse.json(
      { error: "La contraseña debe tener al menos 8 caracteres" },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(password as string);
  const { rows } = await pool.query(
    `UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING email`,
    [userId, passwordHash]
  );
  if (!rows[0]) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  return NextResponse.json({ ok: true, email: rows[0].email });
}
