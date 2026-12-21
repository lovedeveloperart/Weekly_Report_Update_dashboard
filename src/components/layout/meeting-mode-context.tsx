'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ViewMode } from '@/types/database';

interface MeetingModeState {
  meetingMode: boolean;
  setMeetingMode: (v: boolean) => void;
  maskAliases: boolean;
  toggleMaskAliases: () => void;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
}

const MeetingModeContext = createContext<MeetingModeState | null>(null);

/**
 * Presentation state shared by the shell and pages. Entering Meeting Mode never changes the alias
 * mask (a presenter must unmask explicitly). The `.meeting-mode` class on <html> applies projector
 * contrast tokens.
 */
export function MeetingModeProvider({
  defaultView,
  defaultMaskAliases,
  initialMeetingMode = false,
  children,
}: {
  defaultView: ViewMode;
  defaultMaskAliases: boolean;
  initialMeetingMode?: boolean;
  children: ReactNode;
}) {
  const [meetingMode, setMeetingMode] = useState(initialMeetingMode);
  const [maskAliases, setMaskAliases] = useState(defaultMaskAliases);
  const [viewMode, setViewMode] = useState<ViewMode>(defaultView);
  const toggleMaskAliases = useCallback(() => setMaskAliases((v) => !v), []);

  useEffect(() => {
    document.documentElement.classList.toggle('meeting-mode', meetingMode);
    return () => document.documentElement.classList.remove('meeting-mode');
  }, [meetingMode]);

  const value = useMemo(
    () => ({ meetingMode, setMeetingMode, maskAliases, toggleMaskAliases, viewMode, setViewMode }),
    [meetingMode, maskAliases, toggleMaskAliases, viewMode],
  );
  return <MeetingModeContext.Provider value={value}>{children}</MeetingModeContext.Provider>;
}

export function useMeetingMode(): MeetingModeState {
  const ctx = useContext(MeetingModeContext);
  if (!ctx) throw new Error('useMeetingMode must be used inside <MeetingModeProvider>');
  return ctx;
}
