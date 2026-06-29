-- RapidBites — Página de bienvenida editable por tenant
-- La raíz "/" del restaurante muestra una landing configurable; el menú vive en /pedido.
-- Idempotente: seguro de re-ejecutar. Run con scripts/migrate.ts.

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS welcome_enabled    BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS welcome_headline   TEXT;   -- título grande del hero
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS welcome_subtitle   TEXT;   -- descripción / eslogan
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS welcome_banner_url TEXT;   -- imagen de portada (Vercel Blob o URL)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS welcome_hours      TEXT;   -- horario de atención (texto libre)
-- (address y phone ya existen desde 002_restaurant.sql y se reutilizan aquí)
