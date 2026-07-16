import { notFound } from "next/navigation";
import Image from "next/image";
import { getTenant } from "@/lib/tenant";
import { sql } from "@/lib/db";
import { formatMoney, formatDateTime } from "@/lib/currency";
import { PrintButton } from "@/components/PrintButton";

// Recibo de venta público de una cuenta, autorizado por su public_token (sin
// login — mismo patrón que mesa/[token]). Lo abre el cliente desde el link de
// WhatsApp / QR, y Caja lo usa con ?print=1 como vista de impresión térmica.

interface CheckRow {
  id: string;
  status: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  opened_at: string;
  closed_at: string | null;
  table_label: string;
}

interface ItemRow {
  name: string;
  price: number;
  quantity: number;
  emoji: string | null;
}

interface PaymentRow {
  method: string;
  amount: number;
}

const METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  other: "Otro",
};

export default async function ReciboPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { token } = await params;
  const { print } = await searchParams;

  const tenant = await getTenant();
  if (!tenant) notFound();

  const checkRows = await sql`
    SELECT c.id, c.status, c.subtotal, c.tax, c.tip, c.total, c.opened_at, c.closed_at,
           t.label AS table_label
    FROM checks c
    JOIN tables t ON t.id = c.table_id
    WHERE c.public_token = ${token} AND c.tenant_id = ${tenant.id}
    LIMIT 1
  `;
  const check = checkRows[0] as CheckRow | undefined;
  if (!check) notFound();

  const items = (await sql`
    SELECT oi.name_snapshot AS name, oi.price_snapshot AS price, oi.quantity, oi.emoji
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id AND oi.status = 'active'
    WHERE o.check_id = ${check.id}
    ORDER BY oi.created_at
  `) as ItemRow[];

  const payments = (await sql`
    SELECT method, amount FROM payments
    WHERE check_id = ${check.id}
    ORDER BY created_at
  `) as PaymentRow[];

  const money = (c: number) => formatMoney(c, tenant.currency);
  const fecha = formatDateTime(check.closed_at ?? check.opened_at, tenant.timezone, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <main className="min-h-screen bg-bg px-4 py-8">
      <style>{printCss}</style>

      <div id="receipt" className="mx-auto max-w-sm rounded-token border border-border bg-surface p-6 text-text">
        <header className="text-center">
          {tenant.logo_url && (
            <Image
              src={tenant.logo_url}
              alt={tenant.name}
              width={64}
              height={64}
              className="mx-auto mb-2 h-16 w-16 rounded-full object-cover"
            />
          )}
          <p className="text-lg font-bold">{tenant.name}</p>
          {tenant.address && <p className="text-xs text-muted">{tenant.address}</p>}
          {tenant.phone && <p className="text-xs text-muted">Tel: {tenant.phone}</p>}
        </header>

        <div className="my-4 border-t border-dashed border-border pt-3 text-center">
          <p className="font-semibold">Recibo de venta</p>
          <p className="text-xs text-muted">
            {check.table_label} · {fecha}
          </p>
          {check.status !== "closed" && <p className="mt-1 text-xs text-warning">Cuenta en curso — aún sin cerrar</p>}
        </div>

        <div className="space-y-1 text-sm">
          {items.map((it, i) => (
            <div key={i} className="flex justify-between gap-2">
              <span className="text-muted">
                {it.quantity}× {it.name}
              </span>
              <span className="shrink-0 tabular-nums">{money(it.price * it.quantity)}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 space-y-1 border-t border-dashed border-border pt-2 text-sm">
          <Row label="Subtotal" value={money(check.subtotal)} />
          <Row label="Impuesto" value={money(check.tax)} />
          {check.tip > 0 && <Row label="Propina" value={money(check.tip)} />}
          <div className="flex justify-between border-t border-border pt-1 text-base font-bold">
            <span>Total</span>
            <span className="tabular-nums">{money(check.total)}</span>
          </div>
        </div>

        {payments.length > 0 && (
          <div className="mt-3 space-y-1 border-t border-dashed border-border pt-2 text-sm">
            {payments.map((p, i) => (
              <Row key={i} label={`Pago · ${METHOD_LABELS[p.method] ?? p.method}`} value={money(p.amount)} />
            ))}
          </div>
        )}

        <footer className="mt-5 space-y-1 text-center text-xs text-muted">
          <p>¡Gracias por tu visita! 🙌</p>
          <p>Documento informativo — no constituye factura electrónica de venta.</p>
        </footer>
      </div>

      <div className="mx-auto mt-4 flex max-w-sm justify-center print:hidden">
        <PrintButton auto={print === "1"} />
      </div>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

// Impresión térmica (rollo de 80mm): el recibo ocupa todo el ancho del papel,
// sin marco de tarjeta y en negro puro — las térmicas no imprimen grises.
const printCss = `
@media print {
  @page { size: 80mm auto; margin: 4mm; }
  body { background: #fff !important; }
  main { padding: 0 !important; background: #fff !important; min-height: 0 !important; }
  #receipt {
    max-width: 100% !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    background: #fff !important;
  }
  #receipt, #receipt * { color: #000 !important; border-color: #000 !important; }
}
`;
