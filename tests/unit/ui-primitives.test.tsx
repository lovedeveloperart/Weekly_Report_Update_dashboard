import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusPill } from '@/components/ui/status-pill';
import { CarryOverBadge } from '@/components/ui/carry-over-badge';
import { BlockerAgePill } from '@/components/ui/blocker-age-pill';
import { SupabasePauseNotice } from '@/components/ui/supabase-pause-notice';
import { MeetingModeProvider, useMeetingMode } from '@/components/layout/meeting-mode-context';

describe('Editorial UI Primitives (RF-2, RF-5)', () => {
  it('renders Thai status pills with diacritic-safe line-height >= 1.45 and zero emojis (RF-2)', () => {
    const { container } = render(<StatusPill domain="health" value="at_risk" />);
    const pill = screen.getByText('เฝ้าระวัง · At Risk').closest('span');
    expect(pill?.className).toContain('leading-[1.45]');
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('escalates CarryOverBadge (1W neutral, 2W warn, 3W+ crit) and omits 0', () => {
    const { rerender, container } = render(<CarryOverBadge count={0} />);
    expect(container.firstChild).toBeNull();
    rerender(<CarryOverBadge count={2} />);
    expect(screen.getByText('ค้าง 2W').className).toContain('text-warn-ink');
    rerender(<CarryOverBadge count={3} />);
    expect(screen.getByText('ค้าง 3W').className).toContain('text-crit-ink');
  });

  it('formats BlockerAgePill 0 days as เปิดวันนี้ with waitingOn chip', () => {
    render(<BlockerAgePill ageDays={0} waitingOn="IT" />);
    expect(screen.getByText('เปิดวันนี้')).toBeTruthy();
    expect(screen.getByText('รอ: IT')).toBeTruthy();
  });

  it('never auto-unmasks aliases when entering Meeting Mode and renders Supabase pause notice (RF-5)', () => {
    function Probe() {
      const m = useMeetingMode();
      return (
        <div>
          <span data-testid="mask">{String(m.maskAliases)}</span>
          <button onClick={() => m.setMeetingMode(true)}>enter</button>
        </div>
      );
    }
    render(
      <MeetingModeProvider defaultView="operational" defaultMaskAliases={true}>
        <Probe />
      </MeetingModeProvider>,
    );
    fireEvent.click(screen.getByText('enter'));
    expect(screen.getByTestId('mask').textContent).toBe('true');
    expect(document.documentElement.classList.contains('meeting-mode')).toBe(true);
    render(<SupabasePauseNotice />);
    expect(screen.getByText(/Resume/i)).toBeTruthy();
  });
});
