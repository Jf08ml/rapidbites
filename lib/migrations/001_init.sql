-- RapidBites initial schema
-- Run with scripts/migrate.ts against DATABASE_URL_UNPOOLED

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tenants: one row per restaurant / food business
CREATE TABLE IF NOT EXISTS tenants (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT        UNIQUE NOT NULL,
  name        TEXT        NOT NULL,
  logo_url    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Menu items per tenant
CREATE TABLE IF NOT EXISTS menu_items (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL,
  description TEXT,
  price       INTEGER     NOT NULL,   -- stored in cents (e.g. 1200 = $12.00)
  category    TEXT        NOT NULL DEFAULT 'General',
  emoji       TEXT        NOT NULL DEFAULT '🍔',
  available   BOOLEAN     NOT NULL DEFAULT true,
  image_url   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Customer orders per tenant
CREATE TABLE IF NOT EXISTS orders (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_number     SERIAL,
  customer_name    TEXT        NOT NULL,
  customer_phone   TEXT        NOT NULL,
  customer_address TEXT        NOT NULL,
  items            JSONB       NOT NULL DEFAULT '[]',
  total            INTEGER     NOT NULL,  -- cents
  status           TEXT        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending','preparing','on_the_way','delivered')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Admin users per tenant (magic-link auth via NextAuth)
CREATE TABLE IF NOT EXISTS users (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID        REFERENCES tenants(id) ON DELETE CASCADE,
  email       TEXT        UNIQUE NOT NULL,
  role        TEXT        NOT NULL DEFAULT 'admin',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- NextAuth required tables (Email provider needs verification tokens)
CREATE TABLE IF NOT EXISTS verification_tokens (
  identifier  TEXT        NOT NULL,
  token       TEXT        UNIQUE NOT NULL,
  expires     TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (identifier, token)
);

-- NextAuth accounts table (needed by database adapter)
CREATE TABLE IF NOT EXISTS accounts (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                TEXT        NOT NULL,
  provider            TEXT        NOT NULL,
  provider_account_id TEXT        NOT NULL,
  refresh_token       TEXT,
  access_token        TEXT,
  expires_at          INTEGER,
  token_type          TEXT,
  scope               TEXT,
  id_token            TEXT,
  session_state       TEXT,
  UNIQUE (provider, provider_account_id)
);

-- NextAuth sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token TEXT        UNIQUE NOT NULL,
  user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires       TIMESTAMPTZ NOT NULL
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_menu_items_tenant    ON menu_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(tenant_id, available);
CREATE INDEX IF NOT EXISTS idx_orders_tenant        ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_status        ON orders(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_created       ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_email          ON users(email);
CREATE INDEX IF NOT EXISTS idx_sessions_token       ON sessions(session_token);
