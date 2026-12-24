import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { bootstrapInitialAdmin } from '../../scripts/bootstrap-admin';

describe('Starter Seed Data Integrity & Privacy Invariants', () => {
  const sql = readFileSync('supabase/seed.sql', 'utf8');

  it('seeds all 4 real workstreams, 10 anonymized DIST aliases, and 5-step Procurement routine', () => {
    for (const slug of ['procurement-dashboard', 'partnership-dashboard', 'it-asset-data-dashboard', 'sub-contract-dashboard']) {
      expect(sql).toContain(slug);
    }
    for (let i = 1; i <= 10; i++) expect(sql).toContain(`DIST-${String(i).padStart(2, '0')}`);
    for (let i = 1; i <= 5; i++) expect(sql).toContain(`proc_step_${i}`);
  });

  it('contains zero baht/monetary figures, locks latest_published, and seeds last_carried_week_key', () => {
    expect(sql).not.toMatch(/฿|\b\d{1,3}(,\d{3})+\s*(บาท|THB|baht)/i);
    expect(sql).toContain('last_carried_week_key');
    expect(sql).toContain("'latest_published'");
    expect(sql).toContain('ON CONFLICT');
  });
});

describe('bootstrapInitialAdmin', () => {
  it('rejects passwords shorter than 12 characters before touching Supabase', async () => {
    const createUser = vi.fn();
    const client = { auth: { admin: { createUser } } } as never;
    await expect(
      bootstrapInitialAdmin({ email: 'a@b.co', password: 'short', fullName: 'Owner' }, client),
    ).rejects.toThrow(/12/);
    expect(createUser).not.toHaveBeenCalled();
  });
});
