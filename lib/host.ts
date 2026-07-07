// Subdomain → tenant-slug extraction. Pure + edge-safe (no node/DB imports) so it
// can be shared by proxy.ts (edge) and the Credentials authorize() (node).

// Hosts that are platform roots — not tenant subdomains.
export const PLATFORM_HOSTS = new Set([
  "localhost",
  "rapidbites.app",
  "www.rapidbites.app",
  "tuapp.com",
  "www.tuapp.com",
  "res.agenditapp.com",
]);

export function extractTenantSlug(host: string): string | null {
  // Strip port (e.g. localhost:3000 → localhost)
  const hostname = host.split(":")[0];
  if (PLATFORM_HOSTS.has(hostname)) return null;

  const parts = hostname.split(".");

  // *.tuapp.com / *.rapidbites.app — the subdomain is the slug.
  if (parts.length >= 3) {
    const subdomain = parts[0];
    if (subdomain === "www") return null;
    return subdomain;
  }

  // Local dev: demo.localhost
  if (parts.length === 2 && parts[1] === "localhost") {
    return parts[0];
  }

  return null;
}
