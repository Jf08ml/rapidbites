-- RapidBites — zona horaria por tenant (la moneda ya existía en tenants.currency).
-- Idempotente. Run con scripts/migrate.ts.

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'America/Bogota';
