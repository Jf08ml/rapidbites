import { getTenant } from "@/lib/tenant";
import { notFound } from "next/navigation";

// Layout shared by all tenant-specific sub-routes (/pedido, /admin/*)
// The root "/" is handled directly in app/page.tsx
export default async function TenantLayout({ children }: { children: React.ReactNode }) {
  const tenant = await getTenant();
  if (!tenant) notFound();

  return <>{children}</>;
}
