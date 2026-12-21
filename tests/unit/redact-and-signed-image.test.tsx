import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SignedDeliverableImage } from '@/components/deliverables/signed-deliverable-image';
import { BeforeAfterSlider } from '@/components/deliverables/before-after-slider';
import {
  computeScaledDimensions,
  pixelateRegion,
  scaleRect,
  isAcceptedImageType,
} from '@/components/deliverables/redact-canvas-engine';

afterEach(() => vi.unstubAllGlobals());

describe('Client-Side Redaction, Before/After Slider & Signed-URL Auto-Refresh (RF-5)', () => {
  it('scales images proportionally to maxWidth=1920px without upscaling smaller images', () => {
    expect(computeScaledDimensions(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(computeScaledDimensions(1280, 720, 1920)).toEqual({ width: 1280, height: 720 });
  });

  it('silently refreshes expired 15-min Signed URL once on image error (RF-5)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        items: [{ path: 'ws/img.webp', signedUrl: 'https://proj.supabase.co/fresh-url', expiresAt: '2099-01-01T00:00:00Z' }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SignedDeliverableImage
        source="deliverable"
        sourceId="d1"
        path="ws/img.webp"
        initialSignedUrl="https://proj.supabase.co/expired"
        alt="PO View"
      />,
    );
    const img = screen.getByAltText('PO View') as HTMLImageElement;
    fireEvent.error(img);
    await waitFor(() => expect(img.src).toContain('fresh-url'));
    fireEvent.error(img);
    await screen.findByText('ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard ArrowRight on BeforeAfterSlider', () => {
    render(<BeforeAfterSlider beforeUrl="/b.webp" afterUrl="/a.webp" title="Redesign" caption="Clean" />);
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(Number(slider.getAttribute('aria-valuenow'))).toBe(55);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider.getAttribute('aria-valuenow')).toBe('100');
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider.getAttribute('aria-valuenow')).toBe('0');
  });
});

describe('Redaction engine', () => {
  it('pixelates irreversibly: every pixel in a block becomes the block average', () => {
    // 4x2 RGBA image, left 2x2 block = black/white mix, right 2x2 untouched (outside rect)
    const w = 4;
    const data = new Uint8ClampedArray(w * 2 * 4);
    const set = (x: number, y: number, v: number) => data.set([v, v, v, 255], (y * w + x) * 4);
    set(0, 0, 0); set(1, 0, 255); set(0, 1, 255); set(1, 1, 0);
    set(2, 0, 10); set(3, 0, 20); set(2, 1, 30); set(3, 1, 40);
    pixelateRegion(data, w, { x: 0, y: 0, w: 2, h: 2 }, 2);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(data[(y * w + x) * 4]).toBe(128);
    expect(data[(0 * w + 2) * 4]).toBe(10);
    expect(data[(1 * w + 3) * 4]).toBe(40);
  });

  it('maps rectangles from source pixels to the scaled output and clamps them', () => {
    expect(scaleRect({ x: 100, y: 50, w: 200, h: 100, kind: 'blur' }, 0.5, 960, 540)).toEqual({ x: 50, y: 25, w: 100, h: 50 });
    expect(scaleRect({ x: -10, y: -10, w: 50, h: 50, kind: 'blur' }, 1, 30, 30)).toEqual({ x: 0, y: 0, w: 30, h: 30 });
  });

  it('accepts PNG/JPEG/WebP and rejects SVG and other types at intake', () => {
    expect(isAcceptedImageType('image/png')).toBe(true);
    expect(isAcceptedImageType('image/jpeg')).toBe(true);
    expect(isAcceptedImageType('image/webp')).toBe(true);
    expect(isAcceptedImageType('image/svg+xml')).toBe(false);
    expect(isAcceptedImageType('application/pdf')).toBe(false);
  });
});

describe('SignedDeliverableImage hydration safety', () => {
  it('renders the <img> only after mount so onError is always attached before loading starts', async () => {
    const { container } = render(<SignedDeliverableImage source="deliverable" sourceId="d1" path="ws/x.webp" initialSignedUrl="https://p.supabase.co/u" alt="Late" />);
    // After the mount effect (flushed by render) the real image is present.
    expect(await screen.findByAltText('Late')).toBeTruthy();
    expect(container.querySelector('.skeleton')).toBeNull();
  });
});

describe('SignedDeliverableImage placeholder', () => {
  it('renders the deleted-image notice when no URL can be signed', () => {
    render(<SignedDeliverableImage source="snapshot" sourceId="s1" path="ws/x.webp" initialSignedUrl={null} alt="Old" />);
    expect(screen.getByText('ภาพนี้ถูกลบออกจากพื้นที่จัดเก็บแล้ว')).toBeTruthy();
  });
});
