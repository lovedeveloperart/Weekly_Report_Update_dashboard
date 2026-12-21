import { describe, it, expect } from 'vitest';
import { isSupabaseUnavailable } from '@/lib/supabase/availability';

describe('isSupabaseUnavailable (RF-5)', () => {
  it('treats network failures, timeouts and gateway statuses as a paused/unreachable database', () => {
    expect(isSupabaseUnavailable({ message: 'TypeError: fetch failed' })).toBe(true);
    expect(isSupabaseUnavailable({ name: 'AbortError', message: 'This operation was aborted' })).toBe(true);
    expect(isSupabaseUnavailable({ message: 'x', status: 540 })).toBe(true);
    expect(isSupabaseUnavailable({ message: 'x', code: 'PGRST002' })).toBe(true);
  });

  it('does not hide ordinary query or permission errors', () => {
    expect(isSupabaseUnavailable(null)).toBe(false);
    expect(isSupabaseUnavailable({ message: 'permission denied for table tasks', code: '42501' })).toBe(false);
    expect(isSupabaseUnavailable({ message: 'JSON object requested, multiple rows returned', code: 'PGRST116' })).toBe(false);
  });
});
