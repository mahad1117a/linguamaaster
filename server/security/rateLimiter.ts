export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number, now?: number): RateLimitDecision;
  prune(windowMs: number, now?: number): void;
}

interface BucketEntry {
  timestamps: number[];
  lastSeen: number;
}

export class BoundedMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxKeys: number;

  constructor(maxKeys = 5000) {
    this.maxKeys = maxKeys;
  }

  consume(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitDecision {
    const cutoff = now - windowMs;
    const existing = this.buckets.get(key);
    const active = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (active.length >= limit) {
      const oldest = active[0] ?? now;
      const resetAtMs = oldest + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
      if (existing) {
        existing.timestamps = active;
        existing.lastSeen = now;
      }
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
        resetAtMs,
      };
    }

    active.push(now);
    if (!existing && this.buckets.size >= this.maxKeys) {
      this.evictOldest(windowMs, now);
    }
    this.buckets.set(key, { timestamps: active, lastSeen: now });

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - active.length),
      retryAfterSeconds: 0,
      resetAtMs: (active[0] ?? now) + windowMs,
    };
  }

  prune(windowMs: number, now = Date.now()): void {
    const cutoff = now - windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
      if (entry.timestamps.length === 0 || entry.lastSeen < cutoff) {
        this.buckets.delete(key);
      }
    }
  }

  private evictOldest(windowMs: number, now: number): void {
    this.prune(windowMs, now);
    if (this.buckets.size < this.maxKeys) return;

    // Remove oldest 10% entries when saturated
    const toRemove = Math.max(1, Math.floor(this.maxKeys * 0.1));
    let removed = 0;
    for (const key of this.buckets.keys()) {
      this.buckets.delete(key);
      removed += 1;
      if (removed >= toRemove) break;
    }
  }
}

export class ConcurrencyLimiter {
  private active = 0;
  private readonly maxConcurrent: number;

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent;
  }

  tryAcquire(): (() => void) | null {
    if (this.active >= this.maxConcurrent) {
      return null;
    }
    this.active += 1;
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.active = Math.max(0, this.active - 1);
      }
    };
  }

  get activeCount(): number {
    return this.active;
  }
}
