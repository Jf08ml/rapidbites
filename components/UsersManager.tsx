"use client";

import { useCallback, useEffect, useState } from "react";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/roles";
import { Button, Card, Dialog, Input, fieldClass, Skeleton, useToast } from "@/components/ui";

interface User {
  id: string;
  email: string;
  role: string;
  name: string | null;
  created_at: string;
}

export function UsersManager({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("waiter");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const [renaming, setRenaming] = useState<User | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [resetting, setResetting] = useState<User | null>(null);
  const [pwdInput, setPwdInput] = useState("");
  const [removing, setRemoving] = useState<User | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/users");
    if (res.ok) setUsers((await res.json()).users);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role, password, name }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Error");
        return;
      }
      setEmail("");
      setName("");
      setPassword("");
      await load();
      toast.success("Usuario creado");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(id: string, newRole: string) {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role: newRole }),
    });
    if (!res.ok) toast.error((await res.json()).error ?? "Error");
    await load();
  }

  async function saveName() {
    if (!renaming) return;
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: renaming.id, name: nameInput }),
    });
    if (!res.ok) toast.error((await res.json()).error ?? "Error");
    else toast.success("Nombre actualizado");
    setRenaming(null);
    await load();
  }

  async function savePassword() {
    if (!resetting) return;
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: resetting.id, password: pwdInput }),
    });
    if (!res.ok) toast.error((await res.json()).error ?? "Error");
    else toast.success("Contraseña actualizada");
    setResetting(null);
    setPwdInput("");
  }

  async function confirmRemove() {
    if (!removing) return;
    const res = await fetch(`/api/users?id=${removing.id}`, { method: "DELETE" });
    if (!res.ok) toast.error((await res.json()).error ?? "Error");
    else toast.success("Usuario eliminado");
    setRemoving(null);
    await load();
  }

  if (loading) return <Skeleton className="h-40" />;

  return (
    <div className="space-y-6">
      {/* Invite form */}
      <Card className="space-y-3">
        <div>
          <p className="font-semibold">Crear usuario</p>
          <p className="text-xs text-muted">Ingresará con su email y la contraseña que definas. Verá solo su área según el rol.</p>
        </div>
        <form onSubmit={invite} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre visible (ej. Carlos)" className={fieldClass} />
            <select value={role} onChange={(e) => setRole(e.target.value)} className={`${fieldClass} cursor-pointer sm:w-44`}>
              {ASSIGNABLE_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </div>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="correo@ejemplo.com" className={fieldClass} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="Contraseña (mín. 8)" className={fieldClass} />
            <Button type="submit" loading={busy}>Crear</Button>
          </div>
        </form>
      </Card>

      {/* Users list */}
      <div className="space-y-2">
        {users.map((u) => (
          <Card key={u.id} className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="truncate font-medium">{u.name || <span className="text-muted">Sin nombre</span>}</p>
              <p className="truncate text-xs text-muted">{u.email}</p>
              {u.id === currentUserId && <p className="text-xs text-primary">Tú</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button onClick={() => { setRenaming(u); setNameInput(u.name ?? ""); }} title="Editar nombre" className="rounded-token border border-border px-2.5 py-1.5 text-sm text-muted hover:text-text">✎</button>
              <select
                value={ASSIGNABLE_ROLES.includes(u.role as never) ? u.role : "admin"}
                onChange={(e) => changeRole(u.id, e.target.value)}
                className="cursor-pointer rounded-token border border-border bg-surface px-2 py-1.5 text-sm"
              >
                {ASSIGNABLE_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
              <button onClick={() => { setResetting(u); setPwdInput(""); }} title="Resetear contraseña" className="rounded-token border border-border px-2.5 py-1.5 text-sm text-muted hover:text-text">🔑</button>
              {u.id !== currentUserId && (
                <button onClick={() => setRemoving(u)} aria-label="Eliminar" className="rounded-token border border-danger/50 px-2.5 py-1.5 text-sm text-danger hover:border-danger">✕</button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Rename dialog */}
      <Dialog
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Nombre visible"
        description="Lo verá el cliente al elegir mesero."
        footer={<><Button variant="outline" onClick={() => setRenaming(null)}>Cancelar</Button><Button onClick={saveName}>Guardar</Button></>}
      >
        <Input data-autofocus value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="Carlos" />
      </Dialog>

      {/* Reset password dialog */}
      <Dialog
        open={!!resetting}
        onClose={() => setResetting(null)}
        title="Resetear contraseña"
        description={resetting ? resetting.email : ""}
        footer={<><Button variant="outline" onClick={() => setResetting(null)}>Cancelar</Button><Button disabled={pwdInput.length < 8} onClick={savePassword}>Guardar</Button></>}
      >
        <Input data-autofocus type="text" value={pwdInput} onChange={(e) => setPwdInput(e.target.value)} placeholder="Nueva contraseña (mín. 8)" />
      </Dialog>

      {/* Remove confirm */}
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Eliminar usuario"
        description={removing ? `¿Eliminar a ${removing.name || removing.email}?` : ""}
        footer={<><Button variant="outline" onClick={() => setRemoving(null)}>Cancelar</Button><Button variant="danger" onClick={confirmRemove}>Eliminar</Button></>}
      />
    </div>
  );
}
