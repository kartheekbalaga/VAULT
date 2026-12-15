import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashPin, isValidPinFormat, verifyPin } from '@/lib/security/pin';
import { signActiveProfileToken, verifyActiveProfileToken } from '@/lib/security/profile-session';
import { sanitizeProfileRow } from '@/features/profiles/server';

describe('PIN hashing & verification', () => {
  it('accepts only 4-digit numeric PINs', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('0000')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('12345')).toBe(false);
    expect(isValidPinFormat('ab12')).toBe(false);
  });

  it('hashes PIN with random salt and verifies in constant time', () => {
    const hash1 = hashPin('4829');
    const hash2 = hashPin('4829');
    expect(hash1).not.toBe('4829');
    expect(hash1).not.toBe(hash2);
    expect(verifyPin('4829', hash1)).toBe(true);
    expect(verifyPin('0000', hash1)).toBe(false);
    expect(verifyPin('4829', null)).toBe(false);
  });
});

describe('Active profile signed session token', () => {
  const secret = 'test-secret-for-unit-tests-only-32bytes';

  it('signs and verifies a valid active profile payload', () => {
    const token = signActiveProfileToken({ profileId: 'prof-111', accountId: 'acct-aaa' }, secret);
    const verified = verifyActiveProfileToken(token, secret);
    expect(verified).not.toBeNull();
    expect(verified?.profileId).toBe('prof-111');
    expect(verified?.accountId).toBe('acct-aaa');
  });

  it('rejects tampered profileId (cross-profile forgery attempt)', () => {
    const token = signActiveProfileToken(
      { profileId: 'prof-user-a', accountId: 'acct-user-a' },
      secret,
    );
    const [, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({
        profileId: 'prof-user-b',
        accountId: 'acct-user-b',
        iat: Math.floor(Date.now() / 1000),
      }),
      'utf8',
    ).toString('base64url');

    expect(verifyActiveProfileToken(`${forgedPayload}.${sig}`, secret)).toBeNull();
  });

  it('rejects tokens signed with a different secret', () => {
    const token = signActiveProfileToken({ profileId: 'prof-111', accountId: 'acct-aaa' }, secret);
    expect(verifyActiveProfileToken(token, 'wrong-secret-key')).toBeNull();
  });
});

describe('Profile DTO sanitization', () => {
  it('strips pin_hash and exposes only has_pin boolean', () => {
    const sanitized = sanitizeProfileRow({
      id: 'p1',
      account_id: 'a1',
      name: 'Aarav',
      role: 'child',
      is_child: true,
      avatar_key: 'silhouette-1',
      accent_color: '#D4B88C',
      pin_hash: 'salt:secret-hash',
      allow_ai_image_gen: false,
      allow_external_sharing: false,
      temp_unit: 'C',
      measurement_unit: 'metric',
      currency: 'INR',
      is_shared_default: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    expect(sanitized.has_pin).toBe(true);
    expect(sanitized.is_child).toBe(true);
    expect('pin_hash' in sanitized).toBe(false);
  });
});

describe('SQL migration & RLS isolation checks', () => {
  it('enables and forces RLS and defines user-scoped policies on accounts and profiles', () => {
    const migrationPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0001_foundation_accounts_profiles.sql',
    );
    const sql = fs.readFileSync(migrationPath, 'utf8').toLowerCase();

    expect(sql).toContain('alter table public.accounts enable row level security');
    expect(sql).toContain('alter table public.accounts force row level security');
    expect(sql).toContain('alter table public.profiles enable row level security');
    expect(sql).toContain('alter table public.profiles force row level security');
    expect(sql).toContain('owner_user_id = auth.uid()');
    expect(sql).toContain('create or replace function public.owns_profile(target_profile_id uuid)');
    expect(sql).toContain(
      "constraint profiles_role_child_sync check ((role = 'child') = is_child)",
    );

    const rlsTestPath = path.join(process.cwd(), 'supabase', 'tests', 'rls_isolation_test.sql');
    const rlsTestSql = fs.readFileSync(rlsTestPath, 'utf8').toLowerCase();
    expect(rlsTestSql).toContain('rls violation');
    expect(rlsTestSql).toContain('rollback');
  });
});
