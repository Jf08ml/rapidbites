"use server";

import { signOut } from "@/auth";

// Shared server action so it can be used from both server and client components
// (a server action defined inline in a server component can't cross a client boundary).
export async function signOutAction() {
  await signOut({ redirectTo: "/admin/login" });
}
