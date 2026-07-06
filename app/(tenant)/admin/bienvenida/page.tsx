import { redirect } from "next/navigation";

// "Bienvenida" se unificó dentro de /admin/configuracion (pestaña "bienvenida").
export default function AdminBienvenidaPage() {
  redirect("/admin/configuracion?tab=bienvenida");
}
