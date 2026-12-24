import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SignedDeliverableImage } from '@/components/deliverables/signed-deliverable-image';
import { BeforeAfterSlider } from '@/components/deliverables/before-after-slider';
import { computeScaledDimensions } from '@/components/deliverables/redact-canvas-engine';

describe('Client-Side Redaction, Before/After Slider & Signed-URL Auto-Refresh (RF-5)', () => {
  it('scales images proportionally to maxWidth=1920px without upscaling smaller images', () => {
    expect(computeScaledDimensions(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(computeScaledDimensions(1280, 720, 1920)).toEqual({ width: 1280, height: 720 });
  });

  it('silently refreshes expired 15-min Signed URL once on image error (RF-5)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [{ path: 'ws/img.webp', signedUrl: 'https://proj.supabase.co/fresh-url', expiresAt: '2099-01-01T00:00:00Z' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<SignedDeliverableImage source="deliverable" sourceId="d1" path="ws/img.webp" initialSignedUrl="https://proj.supabase.co/expired" alt="PO View" />);
    const img = screen.getByAltText('PO View') as HTMLImageElement;
    fireEvent.error(img);
    await waitFor(() => expect(img.src).toContain('fresh-url'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard ArrowRight on BeforeAfterSlider', () => {
    render(<BeforeAfterSlider beforeUrl="/b.webp" afterUrl="/a.webp" title="Redesign" caption="Clean" />);
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(Number(slider.getAttribute('aria-valuenow'))).toBe(55);
  });
});
