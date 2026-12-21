import { describe, it, expect, vi } from 'vitest';
import { bootstrapInitialAdmin, type BootstrapClient } from '../../scripts/bootstrap-admin';

function fakeClient(opts: { existingId?: string } = {}) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const createUser = vi.fn().mockImplementation(async () =>
    opts.existingId
      ? { data: { user: null }, error: { code: 'email_exists', message: 'already registered' } }
      : { data: { user: { id: 'new-id' } }, error: null },
  );
  const listUsers = vi.fn().mockResolvedValue({
    data: { users: opts.existingId ? [{ id: opts.existingId, email: 'owner@example.test' }] : [] },
    error: null,
  });
  const client = {
    auth: { admin: { createUser, listUsers } },
    from: vi.fn().mockReturnValue({ upsert }),
  } as unknown as BootstrapClient;
  return { client, createUser, upsert };
}

describe('bootstrapInitialAdmin', () => {
  it('rejects passwords shorter than 12 characters before calling Supabase', async () => {
    const { client, createUser } = fakeClient();
    await expect(
      bootstrapInitialAdmin({ email: 'owner@example.test', password: 'short11char', fullName: 'Owner' }, client),
    ).rejects.toThrow(/12/);
    expect(createUser).not.toHaveBeenCalled();
  });

  it('creates a confirmed user and upserts an active admin profile', async () => {
    const { client, createUser, upsert } = fakeClient();
    const res = await bootstrapInitialAdmin(
      { email: 'Owner@Example.test ', password: 'correct-horse-battery', fullName: 'Project Owner' },
      client,
    );
    expect(res).toEqual({ userId: 'new-id', created: true });
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'owner@example.test', email_confirm: true, password: 'correct-horse-battery' }),
    );
    expect(upsert).toHaveBeenCalledWith(
      {
        id: 'new-id',
        email: 'owner@example.test',
        full_name: 'Project Owner',
        role: 'admin',
        viewer_tier: null,
        default_view: 'operational',
        is_active: true,
      },
      { onConflict: 'id' },
    );
  });

  it('is idempotent: reuses an existing auth user and re-asserts the admin profile', async () => {
    const { client, upsert } = fakeClient({ existingId: 'old-id' });
    const res = await bootstrapInitialAdmin(
      { email: 'owner@example.test', password: 'correct-horse-battery', fullName: 'Project Owner' },
      client,
    );
    expect(res).toEqual({ userId: 'old-id', created: false });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'old-id', role: 'admin' }), { onConflict: 'id' });
  });
});
