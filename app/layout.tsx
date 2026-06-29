import type { Metadata, Viewport } from "next";
import { Geist, Inter, Poppins, Montserrat, Plus_Jakarta_Sans, Nunito } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { ToastProvider } from "@/components/ui";
import { getTenant } from "@/lib/tenant";
import { brandingCssVars, resolveMode } from "@/lib/branding";

// Curated brand fonts (next/font). Only the default preloads; the others load
// when a tenant selects them via --font-active (see lib/branding.ts).
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap", preload: false });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap", preload: false });
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap", preload: false });

const fontVars = [geist, inter, poppins, montserrat, jakarta, nunito].map((f) => f.variable).join(" ");

// Per-tenant browser/PWA identity: title, favicon, apple-touch icon and theme color.
export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  const name = tenant?.name ?? "RapidBites";
  const favicon = tenant?.favicon_url ?? tenant?.logo_url ?? "/icons/icon-192.png";
  const appleIcon = tenant?.pwa_icon_url ?? tenant?.logo_url ?? "/icons/icon-192.png";
  return {
    title: name,
    description: tenant ? `Pedidos de ${name}` : "Pedidos de comida rápida a domicilio",
    manifest: "/manifest.webmanifest",
    icons: { icon: favicon, shortcut: favicon, apple: appleIcon },
    appleWebApp: { capable: true, statusBarStyle: "default", title: name },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const tenant = await getTenant();
  return {
    themeColor: tenant?.brand_primary ?? "#f97316",
    width: "device-width",
    initialScale: 1,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cookieStore, tenant] = await Promise.all([cookies(), getTenant()]);

  // Color mode resolved server-side (no flash): cookie override, unless the tenant
  // locked it, in which case the tenant default wins.
  const cookieTheme = cookieStore.get("theme")?.value;
  const canToggle = tenant ? tenant.allow_theme_toggle : true;
  const mode =
    canToggle && (cookieTheme === "light" || cookieTheme === "dark")
      ? cookieTheme
      : resolveMode(tenant?.default_theme);

  const brandVars = brandingCssVars(tenant);

  return (
    <html lang="es" className={`${fontVars} ${mode === "dark" ? "dark" : ""} h-full`}>
      <body className="min-h-full antialiased font-sans">
        {brandVars && (
          <style dangerouslySetInnerHTML={{ __html: `:root{${brandVars}}` }} />
        )}
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
