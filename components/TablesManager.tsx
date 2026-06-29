"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button, Card, Dialog, Input, EmptyState, Badge, Skeleton, Tabs, fieldClass, useToast, type Tone } from "@/components/ui";
import { FloorPlanEditor } from "@/components/FloorPlanEditor";

interface Table {
  id: string;
  label: string;
  zone: string;
  capacity: number;
  status: "free" | "occupied" | "bill_requested" | "cleaning";
  qr_token: string;
  pos_x: number | null;
  pos_y: number | null;
}

const STATUS_LABEL: Record<Table["status"], string> = {
  free: "Libre",
  occupied: "Ocupada",
  bill_requested: "Pidió cuenta",
  cleaning: "Limpieza",
};
const STATUS_TONE: Record<Table["status"], Tone> = {
  free: "success",
  occupied: "primary",
  bill_requested: "info",
  cleaning: "neutral",
};

export function TablesManager({ baseUrl }: { baseUrl: string }) {
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [zone, setZone] = useState("");
  const [capacity, setCapacity] = useState(4);
  const [creating, setCreating] = useState(false);
  const [qrFor, setQrFor] = useState<Table | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Table | null>(null);
  const [tab, setTab] = useState<"list" | "plan">("list");
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await fetch("/api/tables");
    if (res.ok) setTables((await res.json()).tables);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, zone, capacity }),
      });
      if (!res.ok) {
        toast.error((await res.json()).error ?? "Error creando mesa");
        return;
      }
      setLabel("");
      setZone("");
      setCapacity(4);
      await load();
      toast.success("Mesa creada");
    } finally {
      setCreating(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    await fetch(`/api/tables?id=${deleting.id}`, { method: "DELETE" });
    setDeleting(null);
    await load();
    toast.success("Mesa eliminada");
  }

  async function showQr(table: Table) {
    setQrFor(table);
    setQrDataUrl(null);
    const url = `${baseUrl}/mesa/${table.qr_token}`;
    setQrDataUrl(await QRCode.toDataURL(url, { width: 320, margin: 2 }));
  }

  if (loading) return <Skeleton className="h-40" />;

  return (
    <div className="space-y-6">
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "list", label: "Lista" },
          { value: "plan", label: "Plano del salón" },
        ]}
      />

      {tab === "plan" ? (
        tables.length === 0 ? (
          <EmptyState emoji="🗺️" title="Sin mesas" description="Crea mesas en la pestaña Lista para ubicarlas en el plano." />
        ) : (
          <FloorPlanEditor tables={tables} onChange={setTables} />
        )
      ) : (
      <div className="space-y-6">
      {/* Create form */}
      <Card className="space-y-3">
        <p className="font-semibold">Nueva mesa</p>
        <form onSubmit={createTable} className="space-y-3">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nombre (Mesa 1)" className={fieldClass} />
          <div className="grid grid-cols-2 gap-3">
            <input value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Zona (Terraza)" className={fieldClass} />
            <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} placeholder="Capacidad" className={fieldClass} />
          </div>
          <Button type="submit" fullWidth loading={creating}>Agregar mesa</Button>
        </form>
      </Card>

      {/* Tables list */}
      {tables.length === 0 ? (
        <EmptyState emoji="🪑" title="Aún no hay mesas" description="Crea la primera arriba para generar su QR." />
      ) : (
        <div className="space-y-3">
          {tables.map((t) => (
            <Card key={t.id} className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{t.label}</p>
                <p className="flex items-center gap-2 text-xs text-muted">
                  {t.zone} · {t.capacity} pers <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => showQr(t)}>QR</Button>
                <Button size="sm" variant="danger" onClick={() => setDeleting(t)}>Eliminar</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* QR dialog */}
      <Dialog open={!!qrFor} onClose={() => setQrFor(null)} title={qrFor?.label} size="sm">
        <div className="text-center">
          <div className="mx-auto inline-block rounded-token bg-white p-3">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt={`QR ${qrFor?.label}`} className="mx-auto" />
            ) : (
              <p className="p-10 text-slate-500">Generando…</p>
            )}
          </div>
          {qrFor && <p className="mt-3 break-all text-xs text-muted">{baseUrl}/mesa/{qrFor.qr_token}</p>}
        </div>
      </Dialog>

      {/* Delete confirm */}
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Eliminar mesa"
        description={deleting ? `¿Eliminar ${deleting.label}?` : ""}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="danger" onClick={confirmDelete}>Eliminar</Button>
          </>
        }
      />
      </div>
      )}
    </div>
  );
}
