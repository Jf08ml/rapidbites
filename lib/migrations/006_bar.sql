-- RapidBites — "La Barra": estación de bebidas opcional por tenant.
-- Cada producto tiene una estación (cocina/barra); las líneas de pedido llevan
-- snapshot de la estación + estado de preparación POR LÍNEA, para que cocina y
-- barra avancen sus propios productos sin pisarse.
-- Idempotente. Run con scripts/migrate.ts.

-- ── Flag por tenant ───────────────────────────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS enable_bar BOOLEAN NOT NULL DEFAULT false;

-- ── Estación del producto en la carta ─────────────────────────────────────────
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS station TEXT NOT NULL DEFAULT 'kitchen';
ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_items_station_check;
ALTER TABLE menu_items ADD CONSTRAINT menu_items_station_check CHECK (station IN ('kitchen','bar'));

-- ── Snapshot de estación + estado de preparación por línea ────────────────────
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS station TEXT NOT NULL DEFAULT 'kitchen';
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_station_check;
ALTER TABLE order_items ADD CONSTRAINT order_items_station_check CHECK (station IN ('kitchen','bar'));

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS prep_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_prep_status_check;
ALTER TABLE order_items ADD CONSTRAINT order_items_prep_status_check
  CHECK (prep_status IN ('pending','ready','served'));

-- ── Rol 'bar' ─────────────────────────────────────────────────────────────────
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin','owner','manager','waiter','cashier','kitchen','bar'));

-- ── Backfill ──────────────────────────────────────────────────────────────────
-- Estación de las líneas existentes desde su producto (cuando aún existe).
UPDATE order_items oi SET station = mi.station
FROM menu_items mi
WHERE mi.id = oi.menu_item_id AND oi.station = 'kitchen' AND mi.station <> 'kitchen';

-- Alinear el estado por línea con el estado de la comanda dine-in existente,
-- para que comandas ya servidas/listas no reaparezcan en cocina.
UPDATE order_items oi SET prep_status = CASE
    WHEN o.status IN ('served','delivered') THEN 'served'
    WHEN o.status = 'ready'                 THEN 'ready'
    ELSE 'pending' END
FROM orders o
WHERE o.id = oi.order_id AND o.order_type = 'dine_in';

CREATE INDEX IF NOT EXISTS idx_order_items_station ON order_items(order_id, station, prep_status);
