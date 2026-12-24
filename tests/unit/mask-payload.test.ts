import { describe, expect, it } from 'vitest';
import { maskDistributorNames } from '@/lib/domain/mask-payload';

describe('maskDistributorNames', () => {
  it('replaces the entity name and every free-text mention with the alias', () => {
    const payload = {
      workstreams: [{ cycles: [{ entities: [{ display_name: 'Acme Trading', alias_code: 'DIST-01' }] }] }],
    } as never;
    const out = maskDistributorNames({ headline: 'รอไฟล์จาก Acme Trading', payload }, payload);
    expect(JSON.stringify(out)).not.toContain('Acme Trading');
    expect(out.headline).toBe('รอไฟล์จาก DIST-01');
  });
});
