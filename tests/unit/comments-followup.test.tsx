import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CommentsThread } from '@/components/comments/comments-thread';
import { MeetingModeProvider } from '@/components/layout/meeting-mode-context';

describe('Comments Thread & Follow-up Non-Leakage Guard (RF-4)', () => {
  it('unchecks and disables Follow-up Action Item flag when editor selects team_internal', () => {
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <CommentsThread
          targetType="workstream"
          targetId="ws-1"
          comments={[]}
          roster={[]}
          currentProfile={{ id: 'u1', role: 'editor', full_name: 'BA' } as any}
        />
      </MeetingModeProvider>
    );
    const flagBox = screen.getByLabelText(/แท็กเป็นรายการติดตาม/i) as HTMLInputElement;
    fireEvent.click(flagBox);
    expect(flagBox.checked).toBe(true);
    fireEvent.click(screen.getByLabelText(/ภายในทีม/i));
    expect(flagBox.checked).toBe(false);
    expect(flagBox.disabled).toBe(true);
  });
});
