import { RateLimitError } from "@/server/errors/app-error";
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

class MemoryRateLimiter {
  private store: Map<string, RateLimitEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    // Periodically clean up expired entries to avoid memory leaks
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.store.entries()) {
        if (entry.resetAt <= now) {
          this.store.delete(key);
        }
      }
    }, 60000);

    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  /** Test helper: forget all counters. */
  public reset(): void {
    this.store.clear();
  }

  public check(
    key: string,
    maxRequests: number = 20,
    windowMs: number = 60000
  ): {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
  } {
    const now = Date.now();
    const entry = this.store.get(key);

    if (!entry || entry.resetAt <= now) {
      const resetAt = now + windowMs;
      this.store.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        limit: maxRequests,
        remaining: maxRequests - 1,
        resetAt,
        retryAfterSeconds: 0,
      };
    }

    if (entry.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return {
        allowed: false,
        limit: maxRequests,
        remaining: 0,
        resetAt: entry.resetAt,
        retryAfterSeconds,
      };
    }

    entry.count += 1;
    return {
      allowed: true,
      limit: maxRequests,
      remaining: maxRequests - entry.count,
      resetAt: entry.resetAt,
      retryAfterSeconds: 0,
    };
  }
}

export const rateLimiter = new MemoryRateLimiter();


/** Throws RateLimitError when the in-process window for this key is exhausted. Single-instance only. */
export function enforceRateLimit(key: string, max: number, windowMs = 60000): void {
  const r = rateLimiter.check(key, max, windowMs);
  if (!r.allowed) throw new RateLimitError();
}
