'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ViewMode } from '@/types/database';

interface MeetingModeValue {
  meetingMode: boolean;
  setMeetingMode: (value: boolean) => void;
  maskAliases: boolean;
  toggleMaskAliases: () => void;
  viewMode: ViewMode;
  setViewMode: (value: ViewMode) => void;
}

const MeetingModeContext = createContext<MeetingModeValue | null>(null);

export function MeetingModeProvider({
  defaultView,
  defaultMaskAliases,
  initialMeetingMode = false,
  children,
}: {
  defaultView: ViewMode;
  defaultMaskAliases: boolean;
  initialMeetingMode?: boolean;
  children: React.ReactNode;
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

export function useMeetingMode(): MeetingModeValue {
  const value = useContext(MeetingModeContext);
  if (!value) throw new Error('useMeetingMode must be used inside MeetingModeProvider');
  return value;
}
