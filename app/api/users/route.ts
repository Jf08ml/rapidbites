import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/restaurant";
import { ASSIGNABLE_ROLES } from "@/lib/roles";
import { hashPassword, isStrongEnough } from "@/lib/password";

// GET /api/users — list staff users for the tenant (admin)
export async function GET() {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { rows } = await pool.query(
    `SELECT id, email, role, name, created_at FROM users
     WHERE tenant_id = $1 ORDER BY created_at`,
    [ctx.tenantId]
  );
  return NextResponse.json({ users: rows });
}

// POST /api/users — create a staff user with an initial password (admin sets it
// and hands it to the staffer; they log in with email + password).
export async function POST(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { email, role, password, name } = (await request.json()) as {
    email?: string;
    role?: string;
    password?: string;
    name?: string;
  };
  const cleanEmail = email?.trim().toLowerCase();
  const cleanName = name?.trim() || null;
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return NextResponse.json({ error: "Email inválido" }, { status: 400 });
  }
  if (!role || !ASSIGNABLE_ROLES.includes(role as never)) {
    return NextResponse.json({ error: "Rol inválido" }, { status: 400 });
  }
  if (!isStrongEnough(password ?? "")) {
    return NextResponse.json({ error: "La contraseña debe tener al menos 8 caracteres" }, { status: 400 });
  }

  const passwordHash = await hashPassword(password as string);

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (tenant_id, email, role, password_hash, name) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, role, name, created_at`,
      [ctx.tenantId, cleanEmail, role, passwordHash, cleanName]
    );
    return NextResponse.json({ user: rows[0] }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Ese email ya está registrado" }, { status: 409 });
    }
    throw err;
  }
}

// PATCH /api/users — change a user's role and/or reset their password (admin).
export async function PATCH(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id, role, password, name } = (await request.json()) as {
    id?: string;
    role?: string;
    password?: string;
    name?: string;
  };
  if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });

  // ── Update display name ───────────────────────────────────────────────────────
  if (name !== undefined) {
    const { rows } = await pool.query(
      `UPDATE users SET name = $3 WHERE id = $1 AND tenant_id = $2
       RETURNING id, email, role, name`,
      [id, ctx.tenantId, name.trim() || null]
    );
    if (!rows[0]) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    return NextResponse.json({ user: rows[0] });
  }

  // ── Reset password ──────────────────────────────────────────────────────────
  if (password !== undefined) {
    if (!isStrongEnough(password)) {
      return NextResponse.json({ error: "La contraseña debe tener al menos 8 caracteres" }, { status: 400 });
    }
    const passwordHash = await hashPassword(password);
    const { rows } = await pool.query(
      `UPDATE users SET password_hash = $3 WHERE id = $1 AND tenant_id = $2
       RETURNING id, email, role`,
      [id, ctx.tenantId, passwordHash]
    );
    if (!rows[0]) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    return NextResponse.json({ user: rows[0] });
  }

  // ── Change role ─────────────────────────────────────────────────────────────
  if (!role || !ASSIGNABLE_ROLES.includes(role as never)) {
    return NextResponse.json({ error: "id y rol válido requeridos" }, { status: 400 });
  }
  if (id === ctx.userId && role !== "admin") {
    return NextResponse.json({ error: "No puedes quitarte tu propio rol de administrador" }, { status: 400 });
  }

  const { rows } = await pool.query(
    `UPDATE users SET role = $3 WHERE id = $1 AND tenant_id = $2
     RETURNING id, email, role`,
    [id, ctx.tenantId, role]
  );
  if (!rows[0]) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  return NextResponse.json({ user: rows[0] });
}

// DELETE /api/users?id=xxx (admin) — cannot delete self
export async function DELETE(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (id === ctx.userId) return NextResponse.json({ error: "No puedes eliminarte a ti mismo" }, { status: 400 });

  await pool.query(`DELETE FROM users WHERE id = $1 AND tenant_id = $2`, [id, ctx.tenantId]);
  return NextResponse.json({ ok: true });
}
