import { Duration } from '@rtpaulino/duration';

export interface FeatureFlagsCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttl?: Duration): Promise<void>;
}
