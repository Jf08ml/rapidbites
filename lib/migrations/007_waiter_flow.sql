-- RapidBites — Flujo cliente → mesero → cocina (dine-in con mesero intermediario).
-- El pedido del cliente desde el QR ya NO va directo a cocina: entra como
-- 'awaiting_waiter' (sin cuenta), el mesero lo confirma/edita/rechaza y al
-- confirmarlo se abre la cuenta y se manda a cocina/barra.
-- Idempotente. Run con scripts/migrate.ts.

-- ── Pedido pendiente de confirmación + mesero solicitado ──────────────────────
ALTER TABLE orders ADD COLUMN IF NOT EXISTS requested_waiter_id UUID
  REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending','preparing','on_the_way','delivered',
                    'awaiting_waiter','in_kitchen','ready','served','cancelled'));

-- ── Nombre visible del usuario (para que el cliente elija a su mesero) ─────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;

-- Pedidos pendientes por tenant (cola "por confirmar" del salón).
CREATE INDEX IF NOT EXISTS idx_orders_awaiting
  ON orders(tenant_id) WHERE status = 'awaiting_waiter';
