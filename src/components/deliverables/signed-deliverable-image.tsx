'use client';

/* eslint-disable @next/next/no-img-element -- private signed URLs must not go through the image optimiser */
import { useEffect, useState } from 'react';
import { MICROCOPY } from '@/lib/domain/glossary';

export interface SignedImageProps {
  source: 'deliverable' | 'snapshot';
  sourceId: string;
  path: string;
  initialSignedUrl: string | null;
  alt: string;
  className?: string;
  meetingMode?: boolean;
}

export function SignedDeliverableImage({ source, sourceId, path, initialSignedUrl, alt, className, meetingMode }: SignedImageProps) {
  const [url, setUrl] = useState(initialSignedUrl);
  const [state, setState] = useState<'ok' | 'purged' | 'offline'>(initialSignedUrl ? 'ok' : 'purged');
  const [refreshed, setRefreshed] = useState(false);

  useEffect(() => {
    setUrl(initialSignedUrl);
    setState(initialSignedUrl ? 'ok' : 'purged');
    setRefreshed(false);
  }, [initialSignedUrl]);

  async function refresh() {
    setRefreshed(true);
    try {
      const res = await fetch('/api/deliverables/signed-urls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, id: sourceId, paths: [path], meetingMode }),
      });
      if (!res.ok) return setState(res.status === 404 ? 'purged' : 'offline');
      const { items } = (await res.json()) as { items: Array<{ signedUrl: string | null }> };
      const next = items[0]?.signedUrl;
      if (!next) return setState('purged');
      setUrl(next);
      setState('ok');
    } catch {
      setState('offline');
    }
  }

  if (state === 'ok' && url) {
    return <img src={url} alt={alt} className={className} onError={() => (refreshed ? setState('purged') : refresh())} />;
  }
  return (
    <span className={`flex min-h-24 flex-col items-center justify-center gap-2 bg-subtle p-3 text-center text-[12px] leading-[1.45] text-ink-tertiary ${className ?? ''}`}>
      {state === 'offline' ? (
        <button type="button" className="btn btn-sm" onClick={refresh}>โหลดภาพใหม่</button>
      ) : (
        MICROCOPY.imagePurged
      )}
    </span>
  );
}
