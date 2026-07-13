import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { TenantWelcome, type FeaturedItem } from "@/components/TenantWelcome";
import Link from "next/link";

// Root page: serves platform landing OR the tenant's welcome page depending on subdomain
export default async function RootPage() {
  const headersList = await headers();
  const tenantSlug = headersList.get("x-tenant-slug");

  // ── Tenant subdomain: show the restaurant's welcome landing ────────────────
  if (tenantSlug) {
    const tenant = await getTenant();
    if (!tenant) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-bg p-8 text-text">
          <div className="text-center">
            <h1 className="text-2xl font-bold">Negocio no encontrado</h1>
            <p className="mt-2 text-muted">El negocio &ldquo;{tenantSlug}&rdquo; no existe.</p>
          </div>
        </main>
      );
    }

    // Si el tenant desactivó la bienvenida, la raíz lleva directo a la carta.
    if (!tenant.welcome_enabled) redirect("/pedido");

    // Unos pocos platos para la sección "De nuestra cocina" — prioriza los que tienen foto.
    const items = await sql`
      SELECT id, name, price, emoji, image_url
      FROM menu_items
      WHERE tenant_id = ${tenant.id} AND available = true
      ORDER BY (image_url IS NOT NULL) DESC, created_at DESC
      LIMIT 4
    `;

    return <TenantWelcome tenant={tenant} items={items as FeaturedItem[]} />;
  }

  // ── Platform landing ───────────────────────────────────────────────────────
  return (
    <main className="min-h-screen bg-bg text-text">
      <section className="flex flex-col items-center justify-center px-6 py-24 text-center">
        <div className="mb-6 text-6xl">🍔</div>
        <h1 className="text-5xl font-extrabold sm:text-6xl">
          Rapid<span className="text-primary">Bites</span>
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          La plataforma multi-tenant para restaurantes y negocios de comida rápida.
          Abre tu tienda online en minutos, recibe pedidos y gestiona todo desde tu celular.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/registro" className="rounded-token bg-primary px-6 py-3 font-semibold text-on-primary transition-opacity hover:opacity-90">
            Abrir mi tienda
          </Link>
          <a href="#features" className="rounded-token border border-border px-6 py-3 font-semibold text-muted transition-colors hover:border-primary hover:text-text">
            Saber más
          </a>
        </div>
      </section>

      <section id="features" className="px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-12 text-center text-3xl font-bold">Todo lo que necesitas</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              { emoji: "📱", title: "PWA Nativa", desc: "Instálala como app en iOS y Android. Funciona sin conexión." },
              { emoji: "🔔", title: "Notificaciones Push", desc: "Te avisamos al instante cada vez que llega un pedido nuevo." },
              { emoji: "🏪", title: "Multi-Tenant", desc: "Cada negocio tiene su propio subdominio y panel de control." },
            ].map((f) => (
              <div key={f.title} className="rounded-token border border-border bg-surface p-6 text-center">
                <div className="mb-3 text-4xl">{f.emoji}</div>
                <h3 className="mb-2 font-bold">{f.title}</h3>
                <p className="text-sm text-muted">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border px-6 py-8 text-center text-sm text-muted">
        © {new Date().getFullYear()} RapidBites · Hecho con ❤️ en Colombia
      </footer>
    </main>
  );
}
