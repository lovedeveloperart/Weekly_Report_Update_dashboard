/**
 * E2E baseline: fresh local database (migrations + seed) and a bootstrapped admin, so the
 * irreversible weekly publish always starts from the same state.
 * Requires the local Supabase stack (`npx supabase start`) and `.env.local` pointing at it.
 */
import { execSync } from 'node:child_process';
import { E2E_ADMIN } from './helpers';

export default function globalSetup() {
  if (process.env.E2E_SKIP_RESET === '1') return;
  execSync('npx supabase db reset', { stdio: 'inherit' });
  execSync('npx tsx --env-file=.env.local scripts/bootstrap-admin.ts', {
    stdio: 'inherit',
    env: { ...process.env, BOOTSTRAP_ADMIN_EMAIL: E2E_ADMIN.email, BOOTSTRAP_ADMIN_PASSWORD: E2E_ADMIN.password, BOOTSTRAP_ADMIN_NAME: 'Project Owner' },
  });
}
