import { redirect } from "next/navigation";

// "Usuarios" se unificó dentro de /admin/configuracion (pestaña "usuarios").
export default function AdminUsuariosPage() {
  redirect("/admin/configuracion?tab=usuarios");
}
