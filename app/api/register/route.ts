import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { hashPassword, isStrongEnough } from "@/lib/password";

// Subdomains we never let a tenant claim (platform/infra names).
const RESERVED_SLUGS = new Set([
  "www", "admin", "api", "app", "mail", "smtp", "ftp", "blog", "help", "support",
  "dashboard", "account", "accounts", "login", "logout", "register", "registro",
  "signup", "signin", "static", "assets", "cdn", "status", "about", "pricing",
  "contact", "billing", "docs", "dev", "staging", "test",
]);

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/; // 3–30 chars, no leading/trailing hyphen

// POST /api/register — self-service tenant signup. Creates the restaurant +
// its first admin user (email + password) in one transaction.
export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    restaurantName?: string;
    slug?: string;
    email?: string;
    password?: string;
  };

  const restaurantName = body.restaurantName?.trim();
  const slug = body.slug?.trim().toLowerCase();
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";

  if (!restaurantName) {
    return NextResponse.json({ error: "El nombre del restaurante es obligatorio" }, { status: 400 });
  }
  if (!slug || !SLUG_RE.test(slug) || RESERVED_SLUGS.has(slug)) {
    return NextResponse.json(
      { error: "Subdominio inválido o reservado (3–30 letras/números/guiones)" },
      { status: 400 }
    );
  }
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Email inválido" }, { status: 400 });
  }
  if (!isStrongEnough(password)) {
    return NextResponse.json({ error: "La contraseña debe tener al menos 8 caracteres" }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tenantRes = await client.query(
      `INSERT INTO tenants (slug, name) VALUES ($1, $2) RETURNING id`,
      [slug, restaurantName]
    );
    const tenantId: string = tenantRes.rows[0].id;

    await client.query(
      `INSERT INTO users (tenant_id, email, role, password_hash)
       VALUES ($1, $2, 'admin', $3)`,
      [tenantId, email, passwordHash]
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    if ((err as { code?: string }).code === "23505") {
      // Unique violation: slug already taken (email is unique per-tenant, so a
      // brand-new tenant can't collide on email).
      return NextResponse.json({ error: "Ese subdominio ya está en uso" }, { status: 409 });
    }
    console.error("Tenant registration failed:", err);
    return NextResponse.json({ error: "No se pudo crear el restaurante" }, { status: 500 });
  } finally {
    client.release();
  }

  // Build the tenant's login URL from the current (platform) host.
  const proto = request.nextUrl.protocol; // "http:" | "https:"
  const baseHost = (request.headers.get("host") ?? request.nextUrl.host).replace(/^www\./, "");
  const loginUrl = `${proto}//${slug}.${baseHost}/admin/login`;

  return NextResponse.json({ ok: true, slug, loginUrl }, { status: 201 });
}
