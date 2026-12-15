import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const PIN_REGEX = /^\d{4}$/;

export function isValidPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export function hashPin(pin: string): string {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }

  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !isValidPinFormat(pin)) {
    return false;
  }

  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;

  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actualBuf = scryptSync(pin, salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}
