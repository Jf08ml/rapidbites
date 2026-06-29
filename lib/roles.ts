// Shared role definitions and per-area access control.
// Pure module (no server-only imports) so it can be used from proxy.ts and pages.

export const STAFF_ROLES = ["admin", "owner", "manager", "waiter", "cashier", "kitchen", "bar"] as const;
export type Role = (typeof STAFF_ROLES)[number];

// Platform-level role (not a tenant staff role): operates above all restaurants.
export const SUPERADMIN_ROLE = "superadmin";

export function isSuperadmin(role: string | undefined): boolean {
  return role === SUPERADMIN_ROLE;
}

// Roles an admin can assign from the UI.
export const ASSIGNABLE_ROLES: Role[] = ["admin", "waiter", "cashier", "kitchen", "bar"];

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  owner: "Dueño",
  manager: "Gerente",
  waiter: "Mesero",
  cashier: "Cajero",
  kitchen: "Cocina",
  bar: "Barra",
};

// Roles with full access to every /admin area.
const FULL_ACCESS = new Set(["admin", "owner", "manager"]);

// Which roles may enter each area (admin/owner/manager bypass this).
const AREA_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin/salon", roles: ["waiter"] },
  { prefix: "/admin/cocina", roles: ["kitchen"] },
  { prefix: "/admin/barra", roles: ["bar"] },
  { prefix: "/admin/caja", roles: ["cashier"] },
  { prefix: "/admin/reportes", roles: ["cashier"] },
  // Areas with no extra roles here are admin-only: mesas, pedidos, carta, usuarios.
];

export function isStaff(role: string | undefined): boolean {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

// Can this role open the given /admin pathname?
export function canAccess(role: string, pathname: string): boolean {
  if (FULL_ACCESS.has(role)) return true;
  // Dashboard root is available to all staff.
  if (pathname === "/admin" || pathname === "/admin/") return true;
  const area = AREA_ROLES.find((a) => pathname.startsWith(a.prefix));
  if (area) return area.roles.includes(role as Role);
  // Any other /admin/* (mesas, pedidos, carta, usuarios) is admin-only.
  return false;
}

// Where to send a role after login / when blocked from an area.
export function defaultAreaFor(role: string): string {
  switch (role) {
    case "waiter": return "/admin/salon";
    case "kitchen": return "/admin/cocina";
    case "bar": return "/admin/barra";
    case "cashier": return "/admin/caja";
    default: return "/admin";
  }
}
