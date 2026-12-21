'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

/** Shows a single-use activation link once; it is never stored or shown again after closing. */
export function CopyLinkModal({ title, url, help, copyLabel, onClose }: { title: string; url: string; help: string; copyLabel: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ปิด</Button>
          <Button variant="primary" onClick={copy}>
            {copied ? <Check size={15} strokeWidth={1.5} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.5} aria-hidden="true" />}
            {copied ? 'คัดลอกแล้ว' : copyLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="break-all rounded-[6px] border border-border-default bg-subtle px-3 py-2.5 font-mono text-[12.5px] leading-[1.55] text-ink-primary select-all">{url}</p>
        <p className="text-[12.5px] leading-[1.55] text-ink-secondary">{help}</p>
      </div>
    </Modal>
  );
}
