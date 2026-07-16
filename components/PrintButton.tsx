"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";

// Botón de imprimir del recibo público. Con `auto` (llegando desde Caja con
// ?print=1) dispara el diálogo de impresión al cargar — el pequeño retraso deja
// que logo y fuentes terminen de renderizar antes de capturar la página.
export function PrintButton({ auto = false }: { auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => window.print(), 400);
    return () => clearTimeout(id);
  }, [auto]);

  return (
    <Button variant="outline" onClick={() => window.print()}>
      🖨️ Imprimir
    </Button>
  );
}
