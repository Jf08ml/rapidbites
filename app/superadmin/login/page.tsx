import { AuthError } from "next-auth";
import { auth, signIn } from "@/auth";
import { redirect } from "next/navigation";
import { isSuperadmin } from "@/lib/roles";
import { Button, fieldClass } from "@/components/ui";

export default async function SuperadminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (isSuperadmin(session?.user?.role)) redirect("/superadmin");

  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 text-text">
      <div className="w-full max-w-sm rounded-token border border-border bg-surface p-8">
        <div className="mb-8 text-center">
          <span className="text-4xl">🛡️</span>
          <h1 className="mt-3 text-xl font-bold">RapidBites · Superadmin</h1>
          <p className="mt-1 text-sm text-muted">Panel de control de la plataforma</p>
        </div>

        {error && (
          <div className="mb-4 rounded-token border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            Credenciales incorrectas.
          </div>
        )}

        <form
          action={async (formData: FormData) => {
            "use server";
            try {
              await signIn("credentials", {
                email: formData.get("email"),
                password: formData.get("password"),
                redirectTo: "/superadmin",
              });
            } catch (err) {
              if (err instanceof AuthError) redirect("/superadmin/login?error=CredentialsSignin");
              throw err;
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
            <input id="email" name="email" type="email" required placeholder="super@rapidbites.app" className={fieldClass} />
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium">Contraseña</label>
            <input id="password" name="password" type="password" required placeholder="••••••••" className={fieldClass} />
          </div>
          <Button type="submit" fullWidth>Ingresar</Button>
        </form>
      </div>
    </main>
  );
}
