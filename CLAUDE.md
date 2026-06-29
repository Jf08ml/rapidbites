# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

> **Next.js 16 (16.2.7) + React 19.** This codebase uses conventions that differ from older Next.js. Most importantly there is **no `middleware.ts`** — request interception lives in `proxy.ts` at the repo root (exports a `proxy` function + `config.matcher`). Before writing framework code, consult the bundled docs in `node_modules/next/dist/docs/` (e.g. `01-app/01-getting-started/16-proxy.md`).

## Commands

```bash
npm run dev          # start dev server (localhost:3000)
npm run build        # production build
npm run start        # serve production build
npm run lint         # eslint (flat config, eslint-config-next)
npm run db:migrate   # run all lib/migrations/*.sql in order — needs DATABASE_URL_UNPOOLED
npm run db:seed      # create the "demo" tenant + sample menu — needs DATABASE_URL_UNPOOLED
```

There is **no test runner** configured. Migrations and seeds are plain `tsx` scripts that load `.env.local` via dotenv and connect with `DATABASE_URL_UNPOOLED` (the non-pooled Neon URL), distinct from the runtime `DATABASE_URL`.

Path alias: `@/*` maps to the repo root (e.g. `@/lib/db`, `@/auth`).

## Architecture

RapidBites is a **multi-tenant restaurant SaaS** — each restaurant is a `tenant` resolved by subdomain. One deployment serves delivery ("comandas") and dine-in (salón/POS) workflows; a tenant can enable either or both via `enable_delivery` / `enable_dinein`.

### Tenant resolution (the spine of the app)
1. `proxy.ts` reads the `Host` header, extracts the subdomain slug (`demo.localhost`, `demo.tuapp.com`), and injects it as the `x-tenant-slug` request header. Platform hosts (`localhost`, `rapidbites.app`, `www`) resolve to **no** tenant. **Dev only:** on a plain `localhost` with no subdomain, `?slug=<tenant>` resolves the tenant and is pinned in a `dev-tenant` cookie (so later navigations that drop the query still resolve); `auth.ts`'s `authorize()` reads the same cookie so login works. This is hard-gated behind `NODE_ENV !== "production"` — in prod the subdomain is the sole source of truth and there is no query/cookie override.
2. `proxy.ts` also guards `/admin/**`: it calls `auth()`, redirects unauthenticated users to `/admin/login`, and enforces per-area role access via `lib/roles.ts`.
3. Server Components read the slug with `getTenant()` / `getTenantId()` (`lib/tenant.ts`), which await `headers()` and look up the `tenants` row.
4. API routes resolve the tenant the same way and **scope every query by `tenant_id`** — there is no row-level security, so tenant isolation is the caller's responsibility on every query.

### Auth & roles
- NextAuth v5 beta with the **Credentials provider (email + password)** and **JWT sessions** (Credentials cannot use database sessions). Split config for edge-safety: `auth.config.ts` holds the provider-less, edge-safe config (callbacks, JWT strategy) that `proxy.ts` uses to decode the cookie; `auth.ts` adds the Credentials provider whose `authorize()` uses `node:crypto` (via `lib/password.ts`) + the DB and must stay out of the edge bundle. The `jwt`/`session` callbacks carry `role` + `tenantId` (typed in `types/next-auth.d.ts`). Set `AUTH_SECRET` (falls back to `NEXTAUTH_SECRET`).
- **Tenant isolation in auth:** `authorize()` looks up the user by `(subdomain's tenant, email)`, so a login only succeeds for a user that belongs to that subdomain. Combined with host-only cookies this guarantees a session on `a.host` can only be tenant A. `requireStaff()` additionally asserts `session.user.tenantId === <subdomain tenant id>` as defense-in-depth. Passwords are scrypt-hashed (`lib/password.ts`, no external dep). Self-service tenant signup lives at `/registro` → `POST /api/register` (creates `tenant` + first `admin` user).
- `lib/roles.ts` is a **pure module** (no server-only imports) so both `proxy.ts` and pages can use it. Roles: `admin/owner/manager` (full access) plus `waiter→/admin/salon`, `kitchen→/admin/cocina`, `cashier→/admin/caja & /admin/reportes`. `canAccess()` / `defaultAreaFor()` drive routing.
- **Platform superadmin** (`superadmin`) is a single **env-based** credential (`SUPERADMIN_EMAIL` + `SUPERADMIN_PASSWORD_HASH`, or `SUPERADMIN_PASSWORD` in dev) — **not** a DB row and not a tenant staff role. `lib/superadmin.ts` verifies it and `authorize()` tries it **first** (the email is reserved, so it can't be shadowed by a tenant login); it yields a session with `role: "superadmin"`, `tenantId: null`. It lives on the **platform host** (no subdomain): `proxy.ts` guards `/superadmin/**`, login at `/superadmin/login`, panel at `/superadmin` (lists every tenant, resets any tenant user's password via `POST /api/superadmin/reset-password`, and deletes a restaurant + all its data via `DELETE /api/superadmin/tenants?id=` — both gated by `requireSuperadmin()`). Tenant deletion relies on `ON DELETE CASCADE` on every `tenant_id` FK; Redis push subs (`push:subs:<tenantId>`) are cleaned best-effort since they live outside Postgres. Generate a hash with `npx tsx scripts/hash-password.ts "<pwd>"`.
- API routes use `requireStaff()` / `requireAdmin()` from `lib/restaurant.ts` to resolve `{tenantId, userId, role}` and reject unauthorized callers.

### Data layer
- **Postgres on Neon** via `@neondatabase/serverless` (`lib/db.ts`): `sql` is the tagged-template client for single edge-compatible queries; `pool` is a connection `Pool` used for transactions and multi-statement work. Use `pool.connect()` + `BEGIN/COMMIT/ROLLBACK` for anything atomic (see `app/api/orders/route.ts`).
- Schema lives in `lib/migrations/` (`001_init` delivery core, `002_restaurant` dine-in/salón, `003_cash` payments & cash sessions/arqueo, `004_auth` email+password auth, `005_welcome` editable landing fields, `006_bar` "La Barra" station, `007_waiter_flow` customer→waiter approval, `008_branding` per-tenant branding/theme, `009_floorplan` table `pos_x`/`pos_y`). Migrations are **idempotent** (`IF NOT EXISTS`, additive `ALTER`s).
- **The migration runner (`scripts/migrate.ts`) re-applies *every* file in lexical order on each run — there is no applied-migrations tracking.** So every migration must stay valid against the *current* data, not just a fresh DB. Concretely: when a later migration **widens** a `CHECK` constraint (e.g. `users.role` gained `bar`, `orders.status` gained `awaiting_waiter`), the earlier migration that re-declares that constraint must **also** list the full value set — otherwise re-running it fails against rows already using the newer value. Keep the widened list in sync across all migrations that `DROP/ADD` the same constraint.
- **All money is integer cents.** `tax_rate` / `service_rate` are basis points (1900 = 19.00%). `recalcCheckTotals()` recomputes a check from its active order lines server-side — call it inside the transaction after mutating order items.
- Order lines were normalized out of `orders.items` JSONB into the `order_items` table (with `name_snapshot` / `price_snapshot` capturing price at order time). A `check` is an open tab on a `table` that accumulates multiple `orders` (rounds).
- **Customer → waiter → kitchen flow:** a customer order from the QR page does **not** go straight to the kitchen. It is created as `orders.status = 'awaiting_waiter'` with `check_id` NULL and an optional `requested_waiter_id` (the waiter the customer picked; null = any). It holds no check and isn't counted anywhere until a waiter acts on it. The Salón shows these in a "Por confirmar" panel (`getSalonData` returns `pending`; a waiter sees orders addressed to them or to "anyone", full-access roles see all). The waiter can **confirm / edit / reject** via `PATCH /api/orders {orderId, action:'confirm'|'reject', items?}`: confirm optionally replaces the lines, then opens/attaches the table's check (occupying the table), assigns `waiter_id`, sets `in_kitchen` (→ cocina/barra) and recomputes the check; reject sets `cancelled`. Waiter-created rounds (SalonBoard) still go straight to the kitchen. The cashier closes via Caja. Customers pick their waiter from `users.name` (display name, set in `/admin/usuarios`); the mesa page only lists named waiters, else the picker is hidden and it falls back to all.
- **Stations ("La Barra", optional via `tenants.enable_bar`):** each `menu_items.station` is `kitchen` | `bar`; on order it's snapshotted onto `order_items.station` (looked up from the menu item at insert, authoritative). Each line also has its own `prep_status` (`pending→ready→served`) so kitchen and bar advance independently. `getStationTickets(tenantId, station)` (`lib/queries.ts`) returns dine-in rounds with non-served lines for one station, deriving the ticket status from those lines. Advancing is `PATCH /api/orders {orderId, station, lineStatus}` — it moves that station's lines and then recomputes `orders.status` from all active lines (served when all served, ready when none pending) to keep the salón/mesa views coherent. UI: `components/StationDisplay.tsx` drives both `/admin/cocina` (kitchen) and `/admin/barra` (bar), each over its own SSE stream (`/api/stream/cocina`, `/api/stream/barra`). The `bar` staff role (`lib/roles.ts`) lands on `/admin/barra`.

### Realtime (SSE, not WebSockets)
- `lib/sse.ts` (`sseStream`) holds an HTTP connection open and **server-polls a `fetchData` callback every 2s**, emitting only when the JSON payload hash changes, with a 25s heartbeat comment to defeat proxy timeouts. Survives serverless recycling because the client auto-reconnects.
- Stream endpoints live under `app/api/stream/` (`salon`, `cocina`, `barra`, `mesa/[token]`). The client subscribes with the `useEventStream` hook (`components/useEventStream.ts`) wrapping `EventSource`. Shared `fetchData` queries live in `lib/queries.ts` (`getSalonData`, `getStationTickets`, `getMesaData`).

### Web Push (PWA)
- VAPID web-push (`lib/push.ts`). Subscriptions are stored in **Upstash Redis** (`lib/redis.ts`, key `push:subs:<tenantId>`), not Postgres. New delivery orders fire a **fire-and-forget** `POST /api/push/notify` so a push failure never fails the order.
- PWA assets: `public/manifest.json`, `public/sw.js`, `components/ServiceWorkerRegistration.tsx`, `components/PushSubscriber.tsx`.

### Routing layout
- `app/(tenant)/` is a route group for everything tenant-scoped: `mesa/[token]` (public QR self-order), `pedido` (public delivery menu/cart), and `admin/*` (staff areas: salon, cocina, **barra**, caja, pedidos, carta, **bienvenida**, mesas, usuarios, reportes). Its `layout.tsx` calls `getTenant()` and `notFound()`s when no tenant resolves.
- `app/page.tsx` (root `/`) is handled outside the group because `/` may be a platform host with no tenant. For a tenant it renders the **editable welcome page** (`TenantWelcome`, content stored on the `tenants` row, edited at `/admin/bienvenida` via `PATCH /api/tenant`); when `welcome_enabled` is false it redirects to `/pedido` (the menu+cart). Platform hosts get the marketing landing.
- Client UI lives in `components/*` (the `*Manager` / `*Board` / `*Display` components are the interactive admin views); they fetch the `app/api/*` JSON routes and subscribe to the SSE streams.

### Theming & branding (per tenant)
- **Design tokens are CSS variables** in `app/globals.css`, mapped to Tailwind v4 utilities via `@theme inline` → use semantic classes (`bg-bg`, `bg-surface`, `text-text`, `text-muted`, `border-border`, `bg-primary`, `text-on-primary`, `bg-success/warning/danger/info`, `rounded-token`, `font-sans`). **Do not add new hardcoded `slate-*`/`orange-*` colors** — consume tokens so per-tenant theming works.
- Three value layers: (1) neutral defaults flip by mode — `:root` light, `.dark` dark; (2) **tenant brand** (`--primary`, `--radius`, `--font-active`, optional neutral overrides) is serialized by `lib/branding.ts` (`brandingCssVars`) and injected as an inline `:root{…}` `<style>` in `app/layout.tsx` (SSR, no flash), applying in both modes; (3) **mode** = `.dark` class on `<html>`, resolved server-side from the `theme` cookie (falls back to `tenant.default_theme`; locked when `allow_theme_toggle` is false). `ThemeToggle` flips the class + cookie. `getTenant()` is wrapped in React `cache()` so layout + page + metadata share one query.
- **Fonts:** curated set loaded with `next/font` in `app/layout.tsx`; the tenant's choice sets `--font-active` (see `BRAND_FONTS`).
- **Per-tenant PWA identity:** dynamic `app/manifest.webmanifest/route.ts` (name/icons/colors from the tenant) + `generateMetadata`/`generateViewport` in `app/layout.tsx` (title, favicon, apple icon, theme color). Push payloads are branded in `app/api/push/notify` (`sw.js` uses `payload.icon`).
- **Editing:** `/admin/configuracion` (`BrandingManager`, admin-only) with live preview; saves via `PATCH /api/tenant` (NOT NULL brand fields are only set when non-empty — see `REQUIRED_FIELDS`). Image/logo/favicon uploads go through `POST /api/upload` → Vercel Blob (the store must be **public**).

### Design system & UI conventions
- Reusable primitives live in **`components/ui/`** (barrel `@/components/ui`): `Button`/`buttonClasses`/`Spinner`, `Input`/`Textarea`/`Select`/`Field`/`fieldClass`, `Card`, `Badge`, `Skeleton`, `EmptyState`, `PageHeader`, `StatCard`, `Dialog` (focus-trap + Esc + scroll-lock), `Drawer`, `Tabs`, and `ToastProvider`/`useToast`. **Build new UI from these, not raw markup**, and **only with token utilities** (`bg-surface`, `text-text`, `bg-primary`, `rounded-token`, …) — no new `slate-*`/`orange-*`. White-on-color (`bg-danger text-white`) and the QR's `bg-white` are the only sanctioned literal colors.
- **Feedback:** use `useToast()` for success/error and `Dialog` for confirmations — **do not** use `alert()`/`confirm()`/`prompt()`.
- **Admin shell:** all `/admin/*` pages (except `login`) render inside `components/admin/AdminShell` (role-aware sidebar from `lib/roles`, topbar with tenant logo + `ThemeToggle` + `LogoutButton`). `LogoutButton` uses the shared `signOutAction` from `app/actions.ts` (a `"use server"` file) so it works inside client components.

### Conventions worth matching
- Domain language (UI strings, table/column names, comments) is **Spanish**; code identifiers are English. Keep this split.
- Image uploads go to **Vercel Blob** (`@vercel/blob`, `POST /api/upload`); `next.config.ts` whitelists `**.public.blob.vercel-storage.com`.
