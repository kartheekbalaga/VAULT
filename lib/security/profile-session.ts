import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';

export const ACTIVE_PROFILE_COOKIE = 'vault_active_profile';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface ActiveProfileSession {
  profileId: string;
  accountId: string;
  iat: number;
}

function getSigningSecret(): string {
  const configured = process.env.VAULT_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16 && !configured.includes('replace-with-a-random')) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('VAULT_SESSION_SECRET must be set to a secure random string in production.');
  }

  // Local development fallback before .env.local is populated
  return 'vault-local-dev-ephemeral-signing-key-not-for-prod';
}

function computeSignature(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function signActiveProfileToken(
  payload: Omit<ActiveProfileSession, 'iat'>,
  secretOverride?: string,
): string {
  const secret = secretOverride ?? getSigningSecret();
  const fullPayload: ActiveProfileSession = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = computeSignature(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifyActiveProfileToken(
  token: string | undefined | null,
  secretOverride?: string,
): ActiveProfileSession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, receivedSig] = parts;
  if (!payloadB64 || !receivedSig) return null;

  const secret = secretOverride ?? getSigningSecret();
  const expectedSig = computeSignature(payloadB64, secret);

  const receivedBuf = Buffer.from(receivedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (receivedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!timingSafeEqual(receivedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as ActiveProfileSession;
    if (!parsed.profileId || !parsed.accountId || typeof parsed.iat !== 'number') {
      return null;
    }
    const age = Math.floor(Date.now() / 1000) - parsed.iat;
    if (age > SESSION_MAX_AGE_SECONDS || age < -60) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setActiveProfileCookie(profileId: string, accountId: string) {
  const token = signActiveProfileToken({ profileId, accountId });
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_PROFILE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function getActiveProfileFromCookie(): Promise<ActiveProfileSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ACTIVE_PROFILE_COOKIE)?.value;
  return verifyActiveProfileToken(raw);
}

export async function clearActiveProfileCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_PROFILE_COOKIE);
}
