"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Button, fieldClass, useToast } from "@/components/ui";

// Compartir el recibo de venta de una cuenta: QR en pantalla (el cliente lo
// escanea y abre /recibo/[token]), envío asistido por WhatsApp (wa.me abre el
// chat con el texto listo y el cajero solo pulsa enviar — no hay envío
// automático), imprimir y copiar enlace. `message` es el texto de WhatsApp con
// el placeholder {url}, que se sustituye por la URL pública del recibo.
export function ReceiptShare({ token, message }: { token: string; message: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [phone, setPhone] = useState("+57 ");
  const toast = useToast();

  // Solo se monta tras interacción del usuario (drawer/dialog abiertos), así
  // que window siempre existe; el guard cubre cualquier SSR futuro.
  const url = useMemo(
    () => (typeof window === "undefined" ? "" : `${window.location.origin}/recibo/${token}`),
    [token]
  );

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, { width: 220, margin: 2 }).then((dataUrl) => {
      if (!cancelled) setQr(dataUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const digits = phone.replace(/\D/g, "");

  function sendWhatsApp() {
    const text = encodeURIComponent(message.replace("{url}", url));
    window.open(`https://wa.me/${digits}?text=${text}`, "_blank", "noopener");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        {qr ? (
          // bg-white literal: el QR necesita contraste real también en modo oscuro.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR del recibo" className="mx-auto rounded-token bg-white p-1" />
        ) : (
          <div className="mx-auto h-[220px] w-[220px] animate-pulse rounded-token bg-surface" />
        )}
        <p className="mt-2 text-xs text-muted">El cliente puede escanear el QR para ver su recibo.</p>
      </div>

      <div>
        <label className="text-xs text-muted">O enviar por WhatsApp</label>
        <div className="mt-1 flex items-center gap-2">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+57 300 000 0000"
            className={fieldClass}
          />
          <Button variant="success" disabled={digits.length < 8} onClick={sendWhatsApp}>
            Enviar
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => window.open(`/recibo/${token}?print=1`, "_blank", "noopener")}>
          🖨️ Imprimir
        </Button>
        <Button variant="outline" onClick={copyLink}>
          🔗 Copiar enlace
        </Button>
      </div>
    </div>
  );
}
