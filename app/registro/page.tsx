import Link from "next/link";
import { RegisterForm } from "@/components/RegisterForm";

// Public, platform-level signup (served on the apex host, no tenant required).
export default function RegistroPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-12 text-text">
      <div className="w-full max-w-sm rounded-token border border-border bg-surface p-8">
        <div className="mb-8 text-center">
          <span className="text-4xl">🍔</span>
          <h1 className="mt-3 text-xl font-bold">Registra tu restaurante</h1>
          <p className="mt-1 text-sm text-muted">Crea tu tienda en RapidBites en menos de un minuto</p>
        </div>

        <RegisterForm />

        <p className="mt-6 text-center text-xs text-muted">
          ¿Ya tienes cuenta? Ingresa en <span className="text-text">tu-negocio.rapidbites.app/admin</span>
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          <Link href="/" className="hover:text-text">← Volver al inicio</Link>
        </p>
      </div>
    </main>
  );
}
