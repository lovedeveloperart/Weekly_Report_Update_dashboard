'use client';

import { useCallback, useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/actions/run';

/** Runs a Server Action inside a transition and keeps its user-safe error message. */
export function useAction() {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const run = useCallback(<T,>(action: () => Promise<ActionResult<T>>, onOk?: (data: T) => void) => {
    start(async () => {
      const result = await action();
      if (result.ok) {
        setError('');
        onOk?.(result.data);
      } else setError(result.error);
    });
  }, []);
  return { run, error, pending };
}
