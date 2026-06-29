import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { requireAdmin } from "@/lib/restaurant";

// POST /api/upload — admin uploads a branding image (logo, favicon, cover, …) to
// Vercel Blob and gets back a public URL. Multipart form field: `file`.
export async function POST(request: NextRequest) {
  const ctx = await requireAdmin();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Archivo requerido" }, { status: 400 });
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Máximo 5 MB" }, { status: 413 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Solo imágenes" }, { status: 415 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  try {
    const blob = await put(`branding/${ctx.tenantId}/${Date.now()}-${safeName}`, file, {
      access: "public",
      contentType: file.type,
    });
    return NextResponse.json({ url: blob.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al subir";
    // The Blob store must be PUBLIC: branding assets are loaded by the browser /
    // manifest via direct URL, which a private store does not allow.
    const hint = /private/i.test(message)
      ? "El Blob store de Vercel es privado. Crea/usa un Blob store PÚBLICO y actualiza BLOB_READ_WRITE_TOKEN en el entorno."
      : message;
    return NextResponse.json({ error: hint }, { status: 502 });
  }
}
