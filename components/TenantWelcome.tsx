import Link from "next/link";
import Image from "next/image";
import type { Tenant } from "@/lib/tenant";
import { formatMoney } from "@/lib/currency";
import { Badge } from "@/components/ui";

export interface FeaturedItem {
  id: string;
  name: string;
  price: number;
  emoji: string;
  image_url: string | null;
}

// Landing pública de bienvenida del restaurante (raíz "/" del tenant).
// Server component presentacional — el contenido es editable desde /admin/bienvenida
// y el branding (logo, colores) desde /admin/configuracion.
export function TenantWelcome({ tenant, items }: { tenant: Tenant; items: FeaturedItem[] }) {
  const headline = tenant.welcome_headline?.trim() || `Bienvenido a ${tenant.name}`;
  const subtitle =
    tenant.welcome_subtitle?.trim() ||
    "Explora nuestra carta y haz tu pedido en minutos.";
  const hasInfo = Boolean(tenant.welcome_hours?.trim() || tenant.address?.trim() || tenant.phone?.trim());

  return (
    <main className="min-h-screen bg-bg text-text">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {tenant.logo_url && (
              <Image src={tenant.logo_url} alt={tenant.name} width={32} height={32} className="h-8 w-8 shrink-0 rounded-token object-cover" />
            )}
            <span className="truncate font-bold">{tenant.name}</span>
          </div>
          {tenant.enable_delivery && (
            <Link
              href="/pedido"
              className="shrink-0 rounded-token bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Ver carta
            </Link>
          )}
        </div>
      </header>

      {/* Hero — sin foto de portada: el acento de marca (color/logo) hace el trabajo */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/3 rounded-full bg-primary/20 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-2xl px-6 py-16 text-center sm:py-20">
          {tenant.logo_url ? (
            <Image
              src={tenant.logo_url}
              alt={tenant.name}
              width={96}
              height={96}
              className="mx-auto h-20 w-20 rounded-token border border-border object-cover shadow-sm sm:h-24 sm:w-24"
            />
          ) : (
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-token bg-primary/15 text-4xl sm:h-24 sm:w-24">
              🍽️
            </div>
          )}

          {(tenant.enable_delivery || tenant.enable_dinein) && (
            <div className="mt-5 flex justify-center gap-2">
              {tenant.enable_delivery && <Badge tone="primary">🛵 Domicilio</Badge>}
              {tenant.enable_dinein && <Badge tone="primary">🍽️ En el restaurante</Badge>}
            </div>
          )}

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">{headline}</h1>
          <p className="mx-auto mt-3 max-w-md text-muted">{subtitle}</p>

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
                Escanea el QR de tu mesa para pedir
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

      {/* Platos destacados */}
      {items.length > 0 && (
        <section className="mx-auto max-w-2xl px-6 py-4">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-bold">De nuestra cocina</h2>
            <p className="mt-1 text-sm text-muted">Algunos de los favoritos de la casa</p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {items.map((item) => (
              <div key={item.id} className="overflow-hidden rounded-token border border-border bg-surface">
                <div className="relative aspect-square w-full bg-surface-2">
                  {item.image_url ? (
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      fill
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-4xl">{item.emoji}</div>
                  )}
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="text-sm font-bold text-primary">{formatMoney(item.price, tenant.currency)}</p>
                </div>
              </div>
            ))}
          </div>

          {tenant.enable_delivery && (
            <div className="mt-6 text-center">
              <Link href="/pedido" className="text-sm font-semibold text-primary hover:underline">
                Ver carta completa →
              </Link>
            </div>
          )}
        </section>
      )}

      {/* Info del negocio */}
      {hasInfo && (
        <section className="mx-auto max-w-2xl px-6 py-8">
          <div className="grid divide-y divide-border rounded-token border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {tenant.welcome_hours?.trim() && <InfoItem emoji="🕒" title="Horario" value={tenant.welcome_hours} />}
            {tenant.address?.trim() && <InfoItem emoji="📍" title="Dirección" value={tenant.address} />}
            {tenant.phone?.trim() && <InfoItem emoji="📞" title="Teléfono" value={tenant.phone} />}
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-border px-6 py-10 text-center">
        <p className="font-semibold text-text">{tenant.name}</p>
        <p className="mt-1 text-xs text-muted">
          © {new Date().getFullYear()} {tenant.name}
        </p>
        <Link href="/admin/login" className="mt-6 inline-block text-[11px] text-muted/60 hover:text-muted">
          Acceso del equipo
        </Link>
      </footer>
    </main>
  );
}

function InfoItem({ emoji, title, value }: { emoji: string; title: string; value: string }) {
  return (
    <div className="flex items-start gap-3 p-5">
      <span className="text-xl">{emoji}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">{title}</p>
        <p className="mt-0.5 whitespace-pre-line text-sm text-text">{value}</p>
      </div>
    </div>
  );
}
