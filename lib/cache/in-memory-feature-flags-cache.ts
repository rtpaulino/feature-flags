import { Duration } from '@rtpaulino/duration';
import { FeatureFlagsCache } from './feature-flags-cache';

export class InMemoryFeatureFlagsCache implements FeatureFlagsCache {
  private cache = new Map<string, { value: unknown; expiresAt: number }>();

  async get(key: string): Promise<unknown> {
    const record = this.cache.get(key);
    if (!record || record.expiresAt < Date.now()) {
      return null;
    }

    return record.value;
  }

  async set(key: string, value: unknown, ttl?: Duration): Promise<void> {
    const expiresAt = ttl ? Date.now() + ttl.inMillis : Infinity;
    this.cache.set(key, { value, expiresAt });
  }

  async clear(): Promise<void> {
    this.cache.clear();
  }
}
