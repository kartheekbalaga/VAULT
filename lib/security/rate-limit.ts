interface RateLimitEntry {
  timestamps: number[];
}

const BUCKETS = new Map<string, RateLimitEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Simple in-memory sliding-window rate limiter for AI, export, upload, and weather endpoints.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  const cutoff = nowMs - windowMs;
  const entry = BUCKETS.get(key) ?? { timestamps: [] };
  const active = entry.timestamps.filter((t) => t > cutoff);

  if (active.length >= limit) {
    const oldest = active[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    BUCKETS.set(key, { timestamps: active });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  active.push(nowMs);
  BUCKETS.set(key, { timestamps: active });

  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitsForTests(): void {
  BUCKETS.clear();
}
