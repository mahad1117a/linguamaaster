export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAtMs: number;
  layer?: string;
}

export interface RateLimitLayerSpec {
  layer: string;
  key: string;
  limit: number;
  windowMs: number;
}

export interface LayeredRateLimitResult {
  allowed: boolean;
  decision: RateLimitDecision;
  deniedLayer?: string;
}

/**
 * Storage abstraction for rate limiting.
 * Default implementation uses bounded in-memory sliding-window buckets.
 * In horizontally scaled / multi-instance deployments, swap this interface
 * for a shared store (e.g. Redis / Upstash atomic Lua sliding window).
 */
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

  /**
   * Evaluates independent stacked rate-limit layers (e.g. IP + Session + Endpoint + Global).
   * Pre-checks all layers first so a request blocked on an outer layer does not fail silently,
   * and rejects as soon as ANY layer is exhausted.
   */
  consumeLayered(layers: RateLimitLayerSpec[], now = Date.now()): LayeredRateLimitResult {
    if (layers.length === 0) {
      return {
        allowed: true,
        decision: {
          allowed: true,
          limit: 0,
          remaining: 0,
          retryAfterSeconds: 0,
          resetAtMs: now,
        },
      };
    }

    let tightestAllowed: RateLimitDecision | null = null;
    for (const spec of layers) {
      const res = this.consume(spec.key, spec.limit, spec.windowMs, now);
      res.layer = spec.layer;
      if (!res.allowed) {
        return {
          allowed: false,
          decision: res,
          deniedLayer: spec.layer,
        };
      }
      if (!tightestAllowed || res.remaining < tightestAllowed.remaining) {
        tightestAllowed = res;
      }
    }

    return {
      allowed: true,
      decision: tightestAllowed!,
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

  get size(): number {
    return this.buckets.size;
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

export function parseTrustedProxySetting(
  rawValue: string | undefined
): boolean | number | string | string[] {
  const trimmed = rawValue?.trim();
  if (!trimmed || trimmed.toLowerCase() === 'false') {
    return false;
  }
  if (trimmed === 'true') {
    // Require explicit hop count or named subnets rather than unconstrained true
    return 1;
  }
  if (/^\d+$/.test(trimmed)) {
    const hops = Number(trimmed);
    return hops > 0 ? hops : false;
  }
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 1) {
    return parts[0];
  }
  return parts.length > 0 ? parts : false;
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
