import { AuthError } from "next-auth";
import Link from "next/link";
import { auth, signIn } from "@/auth";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { Button, fieldClass } from "@/components/ui";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/admin");

  const tenant = await getTenant();
  const { callbackUrl, error } = await searchParams;

  return (
    <main className="flex min-h-screen bg-bg text-text">
      {/* Optional brand image (desktop) */}
      {tenant?.login_image_url && (
        <div className="relative hidden flex-1 lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={tenant.login_image_url} alt={tenant.name} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        </div>
      )}

      <div className="flex flex-1 items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-token border border-border bg-surface p-8">
          <div className="mb-8 text-center">
            <Link href="/" aria-label={`Inicio de ${tenant?.name ?? "RapidBites"}`} className="inline-block transition-opacity hover:opacity-80">
              {tenant?.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={tenant.logo_url} alt={tenant.name} className="mx-auto h-14 w-14 rounded-token object-cover" />
              ) : (
                <span className="text-4xl">🍔</span>
              )}
              <h1 className="mt-3 text-xl font-bold">{tenant?.name ?? "RapidBites"}</h1>
            </Link>
            <p className="mt-1 text-sm text-muted">Ingresa con tu email y contraseña</p>
          </div>

          {error && (
            <div className="mb-4 rounded-token border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              Email o contraseña incorrectos.
            </div>
          )}

          <form
            action={async (formData: FormData) => {
              "use server";
              try {
                await signIn("credentials", {
                  email: formData.get("email"),
                  password: formData.get("password"),
                  redirectTo: callbackUrl ?? "/admin",
                });
              } catch (err) {
                if (err instanceof AuthError) redirect("/admin/login?error=CredentialsSignin");
                throw err;
              }
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
              <input id="email" name="email" type="email" required placeholder="tu@correo.com" className={fieldClass} />
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium">Contraseña</label>
              <input id="password" name="password" type="password" required placeholder="••••••••" className={fieldClass} />
            </div>
            <Button type="submit" fullWidth>Ingresar</Button>
          </form>

          <p className="mt-6 text-center text-xs text-muted">
            ¿No tienes restaurante? <a href="/registro" className="text-primary hover:underline">Regístralo aquí</a>
          </p>
        </div>
      </div>
    </main>
  );
}
