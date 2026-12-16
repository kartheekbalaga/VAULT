const REDACT_KEYS = ['apikey', 'token', 'password', 'secret', 'authorization', 'service_role'];

function sanitizeValue(val: unknown): unknown {
  if (typeof val === 'string') {
    return val
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/eyJ[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+/g, '[REDACTED_JWT]');
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (REDACT_KEYS.some((rk) => k.toLowerCase().includes(rk))) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = sanitizeValue(v);
      }
    }
    return clean;
  }
  return val;
}

export function logError(
  scope: string,
  error: unknown,
  context?: Record<string, unknown>,
): void {
  const message =
    error instanceof Error ? String(sanitizeValue(error.message)) : String(sanitizeValue(error));
  const payload = {
    level: 'error',
    scope,
    message,
    context: context ? sanitizeValue(context) : undefined,
    timestamp: new Date().toISOString(),
  };
  console.error('[VAULT]', JSON.stringify(payload));
}
