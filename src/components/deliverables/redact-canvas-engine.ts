// Redaction is baked into the output pixels, so the uploaded file never contains the original.
export interface RedactRect {
  /** Source-image pixel coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
  mode: 'blur' | 'solid';
}

export function computeScaledDimensions(w: number, h: number, maxWidth: number): { width: number; height: number } {
  if (w <= maxWidth) return { width: w, height: h };
  return { width: maxWidth, height: Math.round((h * maxWidth) / w) };
}

export function drawRedacted(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement | ImageBitmap,
  rects: RedactRect[],
  opts: { maxWidth?: number; pixelBlock?: number } = {},
) {
  const { width, height } = computeScaledDimensions(image.width, image.height, opts.maxWidth ?? 1920);
  const block = opts.pixelBlock ?? 18;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.drawImage(image, 0, 0, width, height);
  const scale = width / image.width;

  for (const rect of rects) {
    const x = Math.max(0, Math.floor(rect.x * scale));
    const y = Math.max(0, Math.floor(rect.y * scale));
    const w = Math.min(width - x, Math.ceil(rect.w * scale));
    const h = Math.min(height - y, Math.ceil(rect.h * scale));
    if (w <= 0 || h <= 0) continue;
    if (rect.mode === 'solid') {
      ctx.fillStyle = '#171717';
      ctx.fillRect(x, y, w, h);
      continue;
    }
    // Pixelate: average each block down to one pixel, then scale back without smoothing.
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.ceil(w / block));
    small.height = Math.max(1, Math.ceil(h / block));
    const sctx = small.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
    ctx.imageSmoothingEnabled = true;
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, quality),
  );

export async function renderRedactedWebP(
  image: HTMLImageElement | ImageBitmap,
  rects: RedactRect[],
  opts: { maxWidth?: number; quality?: number; pixelBlock?: number } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const canvas = document.createElement('canvas');
  drawRedacted(canvas, image, rects, opts);
  let blob = await toBlob(canvas, 'image/webp', opts.quality ?? 0.82);
  // Browsers without a WebP encoder silently return something else.
  if (blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/png');
  return { blob, width: canvas.width, height: canvas.height };
}
