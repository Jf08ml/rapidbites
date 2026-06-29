-- RapidBites — Fase 4: autenticación por contraseña + registro self-service
-- Cambia el login de enlace mágico (Resend) a email + contraseña (provider Credentials).
-- Idempotente. Run con scripts/migrate.ts.

-- ── Contraseña por usuario ────────────────────────────────────────────────────
-- Hash scrypt en formato "scrypt$N$r$p$saltB64$hashB64" (ver lib/password.ts).
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- ── Email único POR TENANT, no global ─────────────────────────────────────────
-- Antes el email era UNIQUE global (heredado del adapter NextAuth de enlace mágico),
-- lo que impedía que la misma persona trabajara en dos restaurantes. Ahora el login
-- está acotado al subdominio, así que el par (tenant_id, email) es la clave natural.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;
DROP INDEX IF EXISTS idx_users_email;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_users_tenant_email ON users (tenant_id, email);

-- Las tablas accounts / sessions / verification_tokens del adapter de enlace mágico
-- quedan sin uso con la estrategia JWT; se conservan por compatibilidad/rollback.
