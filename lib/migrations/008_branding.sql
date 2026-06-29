-- RapidBites — Branding configurable por tenant (logo, colores, fuente, modo, PWA).
-- SOLO ADITIVO (el runner re-ejecuta todas las migraciones; nunca estrechar CHECKs).
-- Los defaults reproducen el look actual (naranja sobre oscuro) para no romper nada.
-- Idempotente. Run con scripts/migrate.ts.

-- ── Logos e imágenes (URLs en Vercel Blob) ────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo_dark_url       TEXT;  -- logo para fondos oscuros
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo_horizontal_url TEXT;  -- variante horizontal
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS favicon_url         TEXT;  -- favicon del navegador
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS pwa_icon_url        TEXT;  -- icono de la PWA / apple-touch
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS cover_image_url     TEXT;  -- portada de la landing
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS login_image_url     TEXT;  -- imagen del login (opcional)

-- ── Colores de marca (hex) ────────────────────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_primary   TEXT NOT NULL DEFAULT '#f97316';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_secondary TEXT NOT NULL DEFAULT '#6366f1';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_success   TEXT NOT NULL DEFAULT '#16a34a';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_warning   TEXT NOT NULL DEFAULT '#d97706';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_danger    TEXT NOT NULL DEFAULT '#dc2626';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_info      TEXT NOT NULL DEFAULT '#0ea5e9';
-- Overrides opcionales de neutrales (nullable → usan el default del modo claro/oscuro).
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_bg        TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_surface   TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_text      TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_muted     TEXT;

-- ── Tipografía / forma ────────────────────────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_font         TEXT NOT NULL DEFAULT 'geist';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_radius       TEXT NOT NULL DEFAULT 'lg';     -- sm|md|lg|xl|full
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_button_style TEXT NOT NULL DEFAULT 'solid';  -- solid|soft|outline

-- ── Modo de color ─────────────────────────────────────────────────────────────
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS default_theme     TEXT    NOT NULL DEFAULT 'dark';  -- dark|light
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS allow_theme_toggle BOOLEAN NOT NULL DEFAULT true;
