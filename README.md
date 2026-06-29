# RapidBites

SaaS **multi-tenant** para restaurantes (delivery + dine-in/POS). Cada restaurante es un *tenant* resuelto por subdominio, con branding configurable, PWA y tiempo real por SSE.

## Características
- **Multi-tenant por subdominio** — cada tenant activa delivery, salón (dine-in) o ambos.
- **Pedido en línea** (delivery con carrito y checkout) + **auto-pedido por QR** en cada mesa.
- **Salón / POS** — mesas con **plano visual** (arrastrar y soltar), comandas y flujo **cliente → mesero → cocina** (el mesero confirma/edita/rechaza).
- **Estaciones** — Cocina (KDS) y **La Barra** (opcional) con estado de preparación por línea.
- **Caja** — cobros con división de cuenta, propinas y arqueo de turno.
- **Branding por tenant** — logo, colores, fuente y modo claro/oscuro, aplicado también a la **PWA** (icono, favicon, nombre y theme color).
- **Superadmin** de plataforma (gestión de restaurantes).
- **Auth** email + contraseña (NextAuth v5) con roles por área.
- **PWA** con notificaciones push (VAPID + Upstash Redis).

## Stack
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Neon Postgres · Upstash Redis · Vercel Blob · NextAuth v5 · Web Push

> Convención de Next.js 16: la intercepción de peticiones vive en `proxy.ts` (no `middleware.ts`). Ver `CLAUDE.md` para la arquitectura completa.

## Desarrollo
```bash
npm install
cp .env.example .env.local   # completa tus credenciales
npm run db:migrate           # aplica lib/migrations/*.sql (usa DATABASE_URL_UNPOOLED)
npm run db:seed              # crea el tenant "demo"
npm run dev                  # http://localhost:3000
```

Otros scripts: `npm run build`, `npm run start`, `npm run lint`.

En desarrollo puedes acceder a un tenant sin subdominio con el query param:
`http://localhost:3000/?slug=demo` (se fija en una cookie; solo activo fuera de producción).

## Despliegue
Pensado para **Vercel**. Configura las variables de entorno de `.env.example` en el proyecto, usa un **Blob store público** para los assets de branding y un dominio con **subdominios por tenant** (`*.tudominio.com`).
