"use client";

import { useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { Tabs } from "@/components/ui";
import { WelcomeManager } from "@/components/WelcomeManager";
import { BrandingManager } from "@/components/BrandingManager";
import { UsersManager } from "@/components/UsersManager";
import { RegionalManager } from "@/components/RegionalManager";
import { ServicesManager } from "@/components/ServicesManager";

export type SettingsTab = "general" | "apariencia" | "bienvenida" | "usuarios";

export function SettingsView({
  defaultTab,
  tenantSlug,
  regionalInitial,
  servicesInitial,
  welcomeInitial,
  brandingInitial,
  currentUserId,
}: {
  defaultTab: SettingsTab;
  tenantSlug: string;
  regionalInitial: ComponentProps<typeof RegionalManager>["initial"];
  servicesInitial: ComponentProps<typeof ServicesManager>["initial"];
  welcomeInitial: ComponentProps<typeof WelcomeManager>["initial"];
  brandingInitial: ComponentProps<typeof BrandingManager>["initial"];
  currentUserId: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<SettingsTab>(defaultTab);

  function change(next: SettingsTab) {
    setTab(next);
    router.replace(`/admin/configuracion?tab=${next}`, { scroll: false });
  }

  return (
    <div>
      <Tabs
        value={tab}
        onChange={change}
        options={[
          { value: "general", label: "General" },
          { value: "apariencia", label: "Apariencia" },
          { value: "bienvenida", label: "Bienvenida" },
          { value: "usuarios", label: "Usuarios" },
        ]}
      />

      <div className="mt-6">
        {tab === "general" && (
          <div className="mx-auto max-w-2xl space-y-8">
            <div>
              <p className="mb-3 text-sm text-muted">
                Qué canales de pedido ofrece <span className="text-text">{tenantSlug}</span>.
              </p>
              <ServicesManager initial={servicesInitial} />
            </div>

            <div>
              <p className="mb-3 text-sm text-muted">
                Moneda y zona horaria. Afectan cómo se muestran precios, horas de turnos, pedidos y reportes
                en toda la app.
              </p>
              <RegionalManager initial={regionalInitial} />
            </div>
          </div>
        )}

        {tab === "apariencia" && (
          <div className="mx-auto max-w-2xl">
            <p className="mb-6 text-sm text-muted">
              Personaliza el branding de tu restaurante. Los cambios se aplican a toda la app y a la PWA
              (icono, favicon, nombre y color del navegador).
            </p>
            <BrandingManager initial={brandingInitial} />
          </div>
        )}

        {tab === "bienvenida" && (
          <div>
            <p className="mb-6 text-sm text-muted">
              Personaliza lo que ven tus clientes al entrar a <span className="text-text">{tenantSlug}</span>.
              Esta página se muestra en la raíz de tu restaurante; la carta vive en{" "}
              <span className="text-text">/pedido</span>.
            </p>
            <WelcomeManager initial={welcomeInitial} />
          </div>
        )}

        {tab === "usuarios" && <UsersManager currentUserId={currentUserId} />}
      </div>
    </div>
  );
}
