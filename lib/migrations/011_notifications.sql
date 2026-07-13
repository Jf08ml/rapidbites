-- RapidBites — historial de notificaciones in-app (bell del admin).
-- Idempotente. Run con scripts/migrate.ts.

CREATE TABLE IF NOT EXISTS notifications (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  body        TEXT,
  url         TEXT,
  roles       TEXT[],     -- NULL = visible para cualquier rol (broadcast)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant_created ON notifications(tenant_id, created_at DESC);

-- Cursor de lectura por usuario (no hay recibos por notificación individual).
ALTER TABLE users ADD COLUMN IF NOT EXISTS notifications_read_at TIMESTAMPTZ NOT NULL DEFAULT now();
