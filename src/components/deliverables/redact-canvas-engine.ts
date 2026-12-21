/**
 * Client-side redaction (editorial-design-system.md §5.4). Redactions are baked into raster pixels
 * on an offscreen canvas before encoding, so the uploaded file never contains the original pixels.
 */
export const MAX_WIDTH = 1920;
export const WEBP_QUALITY = 0.82;
export const PIXEL_BLOCK = 18;
export const SOLID_COLORS = ['#171717', '#E6E3DC'] as const;
const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp']);

/** A box in source-image pixel coordinates. */
export interface RedactRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'blur' | 'solid';
  color?: (typeof SOLID_COLORS)[number];
}

export function isAcceptedImageType(mime: string): boolean {
  return ACCEPTED.has(mime);
}

export function computeScaledDimensions(w: number, h: number, maxWidth: number = MAX_WIDTH): { width: number; height: number } {
  if (w <= maxWidth) return { width: Math.round(w), height: Math.round(h) };
  return { width: maxWidth, height: Math.round((h * maxWidth) / w) };
}

/** Source-pixel rect -> integer output rect, clamped to the output bounds. */
export function scaleRect(r: RedactRect, scale: number, outW: number, outH: number): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(0, Math.floor(Math.min(r.x, r.x + r.w) * scale));
  const y0 = Math.max(0, Math.floor(Math.min(r.y, r.y + r.h) * scale));
  const x1 = Math.min(outW, Math.ceil(Math.max(r.x, r.x + r.w) * scale));
  const y1 = Math.min(outH, Math.ceil(Math.max(r.y, r.y + r.h) * scale));
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** In-place block-average pixelation of one region of an RGBA buffer (irreversible). */
export function pixelateRegion(
  data: Uint8ClampedArray,
  width: number,
  rect: { x: number; y: number; w: number; h: number },
  block: number = PIXEL_BLOCK,
): void {
  for (let by = rect.y; by < rect.y + rect.h; by += block) {
    for (let bx = rect.x; bx < rect.x + rect.w; bx += block) {
      const ex = Math.min(bx + block, rect.x + rect.w);
      const ey = Math.min(by + block, rect.y + rect.h);
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; sum[3] += data[i + 3];
          n++;
        }
      }
      if (!n) continue;
      const avg = sum.map((s) => Math.round(s / n));
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) data.set(avg, (y * width + x) * 4);
      }
    }
  }
}

/** Draws `image` scaled into `ctx` and applies every redaction. Used for both preview and export. */
export function drawRedacted(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  srcW: number,
  outW: number,
  outH: number,
  rects: RedactRect[],
  pixelBlock: number = PIXEL_BLOCK,
): void {
  const scale = outW / srcW;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, outW, outH);
  // The kernel is `pixelBlock` px at export resolution (<=1920 wide); previews use the same proportion.
  const exportW = Math.min(srcW, MAX_WIDTH);
  const block = Math.max(3, Math.round((pixelBlock * outW) / exportW));
  for (const r of rects) {
    const s = scaleRect(r, scale, outW, outH);
    if (!s.w || !s.h) continue;
    if (r.kind === 'solid') {
      ctx.fillStyle = r.color ?? SOLID_COLORS[0];
      ctx.fillRect(s.x, s.y, s.w, s.h);
    } else {
      const img = ctx.getImageData(s.x, s.y, s.w, s.h);
      pixelateRegion(img.data, s.w, { x: 0, y: 0, w: s.w, h: s.h }, block);
      ctx.putImageData(img, s.x, s.y);
    }
  }
}

/** Flattens redactions into a <=1920px WebP (PNG only if the browser cannot encode WebP). */
export async function renderRedactedWebP(
  image: HTMLImageElement | ImageBitmap,
  rects: RedactRect[],
  opts: { maxWidth?: number; quality?: number; pixelBlock?: number } = {},
): Promise<{ blob: Blob; width: number; height: number; mime: 'image/webp' | 'image/png' }> {
  const srcW = 'naturalWidth' in image ? image.naturalWidth : image.width;
  const srcH = 'naturalHeight' in image ? image.naturalHeight : image.height;
  const { width, height } = computeScaledDimensions(srcW, srcH, opts.maxWidth ?? MAX_WIDTH);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is not available');
  drawRedacted(ctx, image, srcW, width, height, rects, opts.pixelBlock);

  const encode = (type: string, q?: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  const webp = await encode('image/webp', opts.quality ?? WEBP_QUALITY);
  if (webp && webp.type === 'image/webp') return { blob: webp, width, height, mime: 'image/webp' };
  const png = await encode('image/png');
  if (!png) throw new Error('Could not encode the redacted image');
  return { blob: png, width, height, mime: 'image/png' };
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
