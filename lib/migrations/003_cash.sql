-- RapidBites — Fase 3: caja / facturación interna (sin DIAN)
-- Pagos por cuenta (con división) + sesiones de caja (arqueo).
-- Idempotente. Run con scripts/migrate.ts.

-- ── Sesiones de caja (arqueo) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cash_sessions (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  cashier_id    UUID        REFERENCES users(id) ON DELETE SET NULL,
  status        TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opening_float INTEGER     NOT NULL DEFAULT 0,   -- base de caja inicial (centavos)
  expected_cash INTEGER,                          -- base + efectivo cobrado en la sesión
  counted_cash  INTEGER,                          -- lo que el cajero contó al cerrar
  difference    INTEGER,                          -- counted - expected
  notes         TEXT,
  opened_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at     TIMESTAMPTZ
);

-- Una sola sesión abierta por tenant a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_cash_session_per_tenant
  ON cash_sessions (tenant_id) WHERE status = 'open';

-- ── Pagos (una cuenta puede tener varios → división) ──────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  check_id         UUID        NOT NULL REFERENCES checks(id) ON DELETE CASCADE,
  cash_session_id  UUID        REFERENCES cash_sessions(id) ON DELETE SET NULL,
  cashier_id       UUID        REFERENCES users(id) ON DELETE SET NULL,
  method           TEXT        NOT NULL CHECK (method IN ('cash','card','transfer','other')),
  amount           INTEGER     NOT NULL CHECK (amount > 0),   -- centavos
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_check   ON payments(check_id);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(cash_session_id);
CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant ON cash_sessions(tenant_id, status);
