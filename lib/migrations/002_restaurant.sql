-- RapidBites — Fase 0 + 1: modo restaurante (salón / POS)
-- Dual-mode: cada tenant puede tener delivery, dine-in, o ambos.
-- Idempotente: seguro de re-ejecutar. Run con scripts/migrate.ts.

-- ── Fase 0: capacidades por tenant ────────────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS enable_delivery BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS enable_dinein   BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS tax_rate        INTEGER NOT NULL DEFAULT 0;   -- puntos básicos: 1900 = 19.00%
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS service_rate    INTEGER NOT NULL DEFAULT 0;   -- propina sugerida, idem
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS currency        TEXT    NOT NULL DEFAULT 'COP';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS address         TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS phone           TEXT;

-- ── Fase 0: roles ─────────────────────────────────────────────────────────────
-- users.role ya existe (default 'admin'). Ampliamos los valores válidos.
-- NOTA: las migraciones se re-ejecutan completas cada vez, así que esta lista debe
-- incluir TODOS los roles válidos hasta hoy (incl. 'bar', añadido en 006) para no
-- chocar con datos existentes. 006 vuelve a declararla de forma autoritativa.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin','owner','manager','waiter','cashier','kitchen','bar'));

-- ── Mesas ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tables (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  label       TEXT        NOT NULL,                 -- "Mesa 5", "Barra 2", etc.
  zone        TEXT        NOT NULL DEFAULT 'General',
  capacity    INTEGER     NOT NULL DEFAULT 4,
  status      TEXT        NOT NULL DEFAULT 'free'
                          CHECK (status IN ('free','occupied','bill_requested','cleaning')),
  qr_token    TEXT        NOT NULL UNIQUE,          -- token público para el QR de auto-pedido
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, label)
);

-- ── Cuentas de mesa (una cuenta abierta acumula varias rondas) ────────────────
CREATE TABLE IF NOT EXISTS checks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  table_id    UUID        NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  waiter_id   UUID        REFERENCES users(id) ON DELETE SET NULL,
  status      TEXT        NOT NULL DEFAULT 'open'
                          CHECK (status IN ('open','bill_requested','closed')),
  guests      INTEGER     NOT NULL DEFAULT 1,
  subtotal    INTEGER     NOT NULL DEFAULT 0,        -- centavos
  tax         INTEGER     NOT NULL DEFAULT 0,
  tip         INTEGER     NOT NULL DEFAULT 0,
  total       INTEGER     NOT NULL DEFAULT 0,
  opened_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at   TIMESTAMPTZ
);

-- Solo una cuenta abierta por mesa a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_check_per_table
  ON checks (table_id) WHERE status <> 'closed';

-- ── Evolución de orders para soportar ambos modos ─────────────────────────────
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'delivery'
  CHECK (order_type IN ('delivery','dine_in','takeaway'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS check_id  UUID REFERENCES checks(id) ON DELETE CASCADE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS table_id  UUID REFERENCES tables(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS waiter_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- En salón los datos de cliente/dirección no son obligatorios.
ALTER TABLE orders ALTER COLUMN customer_name    DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN customer_phone   DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN customer_address DROP NOT NULL;

-- Estados unificados: delivery (pending→preparing→on_the_way→delivered)
-- y dine-in (in_kitchen→ready→served). 'cancelled' común a ambos.
-- (incluye 'awaiting_waiter' de 007 por la misma razón de re-ejecución; 007 la
--  vuelve a declarar de forma autoritativa.)
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending','preparing','on_the_way','delivered',
                    'awaiting_waiter','in_kitchen','ready','served','cancelled'));

-- ── Líneas de pedido normalizadas (reemplazan orders.items JSONB) ─────────────
CREATE TABLE IF NOT EXISTS order_items (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       UUID        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id   UUID        REFERENCES menu_items(id) ON DELETE SET NULL,
  name_snapshot  TEXT        NOT NULL,               -- nombre al momento del pedido
  price_snapshot INTEGER     NOT NULL,               -- precio (centavos) al momento del pedido
  quantity       INTEGER     NOT NULL DEFAULT 1 CHECK (quantity > 0),
  emoji          TEXT,
  modifiers      JSONB       NOT NULL DEFAULT '[]',  -- ["sin cebolla", {extra:"queso", price:200}]
  notes          TEXT,
  status         TEXT        NOT NULL DEFAULT 'active'
                             CHECK (status IN ('active','void')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Backfill: migrar el JSONB existente a order_items (solo si aún está vacío).
INSERT INTO order_items (order_id, menu_item_id, name_snapshot, price_snapshot, quantity, emoji)
SELECT
  o.id,
  CASE WHEN (it->>'id') ~ '^[0-9a-f-]{36}$' THEN (it->>'id')::uuid ELSE NULL END,
  COALESCE(it->>'name', 'Producto'),
  COALESCE((it->>'price')::int, 0),
  COALESCE((it->>'quantity')::int, 1),
  it->>'emoji'
FROM orders o
CROSS JOIN LATERAL jsonb_array_elements(o.items) AS it
WHERE jsonb_typeof(o.items) = 'array'
  AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id);

-- ── Llamadas al mesero ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS waiter_calls (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  table_id    UUID        NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  type        TEXT        NOT NULL DEFAULT 'call'
                          CHECK (type IN ('call','bill','other')),
  note        TEXT,
  status      TEXT        NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','attended')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  attended_at TIMESTAMPTZ
);

-- ── Índices ───────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tables_tenant       ON tables(tenant_id);
CREATE INDEX IF NOT EXISTS idx_checks_tenant_status ON checks(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_checks_table        ON checks(table_id);
CREATE INDEX IF NOT EXISTS idx_orders_check        ON orders(check_id);
CREATE INDEX IF NOT EXISTS idx_orders_type_status  ON orders(tenant_id, order_type, status);
CREATE INDEX IF NOT EXISTS idx_order_items_order   ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_waiter_calls_tenant ON waiter_calls(tenant_id, status);
