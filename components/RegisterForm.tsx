"use client";

import { useState } from "react";
import { Button, fieldClass } from "@/components/ui";

// Turns "Mi Restaurante!" into "mi-restaurante" for the subdomain suggestion.
function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

export function RegisterForm() {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ loginUrl: string } | null>(null);

  const baseHost = typeof window !== "undefined" ? window.location.host.replace(/^www\./, "") : "rapidbites.app";

  function onNameChange(value: string) {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantName: name, slug, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo crear el restaurante");
        return;
      }
      setDone({ loginUrl: data.loginUrl });
      setTimeout(() => { window.location.href = data.loginUrl; }, 1500);
    } catch {
      setError("Error de red. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="text-center">
        <div className="mb-3 text-4xl">🎉</div>
        <h2 className="text-lg font-bold">¡Restaurante creado!</h2>
        <p className="mt-2 text-sm text-muted">Te llevamos a tu panel…</p>
        <a href={done.loginUrl} className="mt-4 inline-block text-primary underline">{done.loginUrl}</a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <div className="rounded-token border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</div>
      )}

      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium">Nombre del restaurante</label>
        <input id="name" value={name} onChange={(e) => onNameChange(e.target.value)} required placeholder="Mi Restaurante" className={fieldClass} />
      </div>

      <div>
        <label htmlFor="slug" className="mb-1 block text-sm font-medium">Subdominio</label>
        <input id="slug" value={slug} onChange={(e) => { setSlug(slugify(e.target.value)); setSlugEdited(true); }} required placeholder="mi-restaurante" className={fieldClass} />
        <p className="mt-1 text-xs text-muted">Tu tienda estará en <span className="text-text">{slug || "tu-negocio"}.{baseHost}</span></p>
      </div>

      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">Email de administrador</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="tu@correo.com" className={fieldClass} />
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">Contraseña</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="Mínimo 8 caracteres" className={fieldClass} />
      </div>

      <Button type="submit" fullWidth loading={busy}>Crear mi restaurante</Button>
    </form>
  );
}
