-- RapidBites — Recibo de venta público (caja → imprimir / WhatsApp / QR)
-- Cada cuenta obtiene un token impredecible que autoriza su página pública
-- /recibo/[token] (mismo patrón que tables.qr_token). El DEFAULT cubre todos
-- los puntos de inserción de checks sin tocar código, y el ADD COLUMN con
-- default volátil rellena las cuentas existentes con tokens únicos.
-- Idempotente: seguro de re-ejecutar.

ALTER TABLE checks ADD COLUMN IF NOT EXISTS public_token TEXT NOT NULL DEFAULT (gen_random_uuid()::text);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_checks_public_token ON checks(public_token);
