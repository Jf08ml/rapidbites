import Link from "next/link";
import Image from "next/image";
import type { Tenant } from "@/lib/tenant";

// Landing pública de bienvenida del restaurante (raíz "/" del tenant).
// Server component presentacional — el contenido es editable desde /admin/bienvenida
// y el branding (portada, logo, colores) desde /admin/configuracion.
export function TenantWelcome({ tenant }: { tenant: Tenant }) {
  const headline = tenant.welcome_headline?.trim() || `Bienvenido a ${tenant.name}`;
  const subtitle =
    tenant.welcome_subtitle?.trim() ||
    "Explora nuestra carta y haz tu pedido en minutos.";
  const cover = tenant.cover_image_url || tenant.welcome_banner_url;

  return (
    <main className="min-h-screen bg-bg text-text">
      {/* Hero */}
      <section className="relative overflow-hidden">
        {cover ? (
          <>
            <div className="relative h-64 w-full sm:h-80">
              <Image src={cover} alt={tenant.name} fill priority sizes="100vw" className="object-cover" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-transparent" />
          </>
        ) : (
          <div className="h-40 w-full bg-gradient-to-br from-primary/25 to-bg sm:h-48" />
        )}

        <div className="relative mx-auto -mt-16 max-w-2xl px-6 text-center sm:-mt-20">
          {tenant.logo_url && (
            <Image
              src={tenant.logo_url}
              alt={tenant.name}
              width={96}
              height={96}
              className="mx-auto h-24 w-24 rounded-token border-4 border-bg object-cover shadow-xl"
            />
          )}
          <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">{headline}</h1>
          <p className="mt-3 text-muted">{subtitle}</p>

          {/* CTAs */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {tenant.enable_delivery && (
              <Link
                href="/pedido"
                className="rounded-token bg-primary px-6 py-3 font-semibold text-on-primary transition-opacity hover:opacity-90"
              >
                🛒 Ver carta y pedir
              </Link>
            )}
            {tenant.enable_dinein && (
              <span className="rounded-token border border-border px-6 py-3 font-semibold text-muted">
                🍽️ Escanea el QR de tu mesa para pedir
              </span>
            )}
            {!tenant.enable_delivery && !tenant.enable_dinein && (
              <Link
                href="/pedido"
                className="rounded-token bg-primary px-6 py-3 font-semibold text-on-primary transition-opacity hover:opacity-90"
              >
                Ver carta
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Info del negocio */}
      <section className="mx-auto max-w-2xl px-6 py-12">
        <div className="grid gap-4 sm:grid-cols-3">
          {tenant.welcome_hours?.trim() && <InfoCard emoji="🕒" title="Horario" value={tenant.welcome_hours} />}
          {tenant.address?.trim() && <InfoCard emoji="📍" title="Dirección" value={tenant.address} />}
          {tenant.phone?.trim() && <InfoCard emoji="📞" title="Teléfono" value={tenant.phone} />}
        </div>
      </section>

      <footer className="border-t border-border px-6 py-8 text-center text-sm text-muted">
        <p>{tenant.name}</p>
        <Link href="/admin/login" className="mt-2 inline-block text-xs text-muted/70 hover:text-text">
          Acceso del equipo
        </Link>
      </footer>
    </main>
  );
}

function InfoCard({ emoji, title, value }: { emoji: string; title: string; value: string }) {
  return (
    <div className="rounded-token border border-border bg-surface p-5 text-center">
      <div className="text-2xl">{emoji}</div>
      <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-primary">{title}</p>
      <p className="mt-1 whitespace-pre-line text-sm text-muted">{value}</p>
    </div>
  );
}
