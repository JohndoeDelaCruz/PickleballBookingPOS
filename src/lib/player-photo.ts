export type PhotoDraft = { blob: Blob; preview: string };

async function encodeCanvas(canvas: HTMLCanvasElement, format: "image/webp" | "image/jpeg", maxBytes: number) {
  for (const quality of [0.86, 0.65, 0.45, 0.25, 0.1]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality)).catch(() => null);
    if (!blob?.size) return null;
    if (blob.size <= maxBytes && (blob.type === format || blob.type === "image/png")) return blob;
    // Unsupported formats fall back to PNG, whose size is unaffected by the quality setting.
    if (blob.type !== format) return null;
  }
  return null;
}

async function encodePhoto(canvas: HTMLCanvasElement, maxBytes: number, background: string) {
  const preferred = await encodeCanvas(canvas, "image/webp", maxBytes);
  if (preferred) return preferred;

  const flattened = canvas.ownerDocument.createElement("canvas");
  flattened.width = canvas.width;
  flattened.height = canvas.height;
  const context = flattened.getContext("2d");
  if (!context) return null;
  context.fillStyle = background;
  context.fillRect(0, 0, flattened.width, flattened.height);
  context.drawImage(canvas, 0, 0);
  return encodeCanvas(flattened, "image/jpeg", maxBytes);
}

export async function encodePhotoDraft(
  canvas: HTMLCanvasElement,
  maxUploadBytes: number,
  background = "#fff",
): Promise<PhotoDraft | null> {
  const blob = await encodePhoto(canvas, maxUploadBytes, background);
  if (!blob) return null;
  return await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? { blob, preview: reader.result } : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}
