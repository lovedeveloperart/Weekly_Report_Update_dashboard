'use client';

import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { MICROCOPY } from '@/lib/domain/glossary';
import { cx } from '@/components/ui/tone';

/**
 * Private-bucket image behind a 15-minute signed URL. On the first load error (expired URL during a
 * long meeting) it asks the server once for a fresh URL; if that fails or the object was purged it
 * shows a calm placeholder instead of a broken image (RF-5).
 */
export function SignedDeliverableImage({
  source,
  sourceId,
  path,
  initialSignedUrl,
  alt,
  className,
  meetingMode = false,
}: {
  source: 'deliverable' | 'snapshot';
  sourceId: string;
  path: string;
  initialSignedUrl: string | null;
  alt: string;
  className?: string;
  meetingMode?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(initialSignedUrl);
  const [refreshed, setRefreshed] = useState(false);
  // Render the <img> only after mount: an image that fails before hydration would otherwise error
  // before React attaches onError, and the expired URL would never be refreshed (RF-5).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  async function handleError() {
    if (refreshed) return setSrc(null);
    setRefreshed(true);
    try {
      const res = await fetch('/api/deliverables/signed-urls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, id: sourceId, paths: [path], meetingMode }),
      });
      if (!res.ok) return setSrc(null);
      const body = (await res.json()) as { items?: { path: string; signedUrl: string | null }[] };
      setSrc(body.items?.find((i) => i.path === path)?.signedUrl ?? null);
    } catch {
      setSrc(null);
    }
  }

  if (!src) {
    return (
      <div className={cx('flex flex-col items-center justify-center gap-2 bg-subtle p-4 text-center', className)}>
        <ImageOff size={18} strokeWidth={1.5} aria-hidden="true" className="text-ink-muted" />
        <p className="text-[12px] leading-[1.45] text-ink-tertiary">{MICROCOPY.imageDeleted}</p>
      </div>
    );
  }
  if (!mounted) return <div aria-hidden="true" className={cx('skeleton', className)} />;
  // Signed URLs are short-lived and per-user; next/image caching would defeat that.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} onError={handleError} className={className} referrerPolicy="no-referrer" />;
}
