/**
 * Anti-AI craft & privacy static audit over src/ (plan Task 16, step 2.7). Runs with `npm test`.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(name) ? [p] : [];
  });
}
const files = walk('src').filter((f) => !f.endsWith('supabase.generated.ts'));
const read = (f: string) => readFileSync(f, 'utf8');
const offenders = (re: RegExp, pool = files) => pool.filter((f) => re.test(read(f)));

describe('Anti-AI & privacy static audit', () => {
  it('has zero emoji codepoints anywhere in src/', () => {
    expect(offenders(/\p{Extended_Pictographic}/u)).toEqual([]);
  });

  it('has no glassmorphism (backdrop blur) and no purple/neon gradients', () => {
    expect(offenders(/backdrop-blur|backdrop-filter/)).toEqual([]);
    expect(offenders(/\b(from|via|to)-(purple|violet|fuchsia|indigo|cyan)-|bg-gradient-to-|linear-gradient|radial-gradient/)).toEqual([]);
  });

  it('never uses Option B auth (email OTP / magic link / SMTP invites)', () => {
    expect(offenders(/signInWithOtp|inviteUserByEmail|signUp\(/)).toEqual([]);
  });

  it('keeps the service role key out of client modules', () => {
    const clientFiles = files.filter((f) => /^\s*['"]use client['"]/.test(read(f)));
    expect(clientFiles.length).toBeGreaterThan(10);
    expect(offenders(/SUPABASE_SERVICE_ROLE_KEY|createAdminSupabaseClient|supabase\/admin/, clientFiles)).toEqual([]);
  });

  it('only reads the service role key in the server-only admin client and env helper', () => {
    expect(offenders(/process\.env\.SUPABASE_SERVICE_ROLE_KEY/)).toEqual(['src/lib/supabase/env.ts']);
  });

  it('has no positive letter-spacing on Thai text utilities (tracking-wide/wider/widest)', () => {
    expect(offenders(/tracking-(wide|wider|widest)\b/)).toEqual([]);
  });

  it('never stores or labels money (baht / currency) in UI copy', () => {
    expect(offenders(/฿|\bTHB\b|ยอดเงิน|Rebate %/)).toEqual([]);
  });
});
