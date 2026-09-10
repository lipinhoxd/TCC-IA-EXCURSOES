import { createHash } from 'node:crypto';
import { AuthError } from '../auth/errors.ts';

export class RateLimit {
  private readonly buckets = new Map<string, { count: number; until: number }>();
  private readonly clock: () => number;
  constructor(clock = Date.now) { this.clock = clock; }
  check(identity: string, limit: number, windowMs = 15 * 60 * 1000): void {
    const now = this.clock();
    for (const [key, bucket] of this.buckets) if (bucket.until <= now) this.buckets.delete(key);
    const key = createHash('sha256').update(identity).digest('hex');
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= 10000) throw new AuthError(429, 'Muitas solicitações. Tente novamente mais tarde.');
      bucket = { count: 0, until: now + windowMs };
      this.buckets.set(key, bucket);
    }
    if (++bucket.count > limit) throw new AuthError(429, 'Muitas solicitações. Tente novamente mais tarde.');
  }
}
