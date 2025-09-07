import { Duration } from '@rtpaulino/duration';
import * as z from 'zod';
import { FeatureFlagsCache } from './cache/feature-flags-cache';
import { FeatureFlagsStorage } from './storage/feature-flags-storage';
import { Logger } from './types';

export type FeatureFlagsConfig<T extends z.ZodObject> = {
  /**
   * Storage adapter to load and save the flags.
   */
  storage: FeatureFlagsStorage;

  /**
   * Namespace to isolate the flags, in case the storage is shared.
   */
  namespace: string;

  /**
   * Default flags, returned when no flags are found or an error happens.
   */
  defaultFlags: z.infer<T>;

  /**
   * Zod schema to validate the flags structure.
   */
  schema: T;

  /**
   * Optional logger. If not specified, no logs will be produced.
   */
  logger?: Logger;

  /**
   * Can be used to customize the cache implementation.
   * If not specified, In Memory cache will be used.
   * Since we don't expect many feature flags, the default cache implementation
   * doesn't have a max size or eviction policy.
   */
  cache?: FeatureFlagsCache;

  /**
   * Cache version, added automatically to the effective cache key.
   * IMPORTANT: Update version every time the schema changes
   * Default to 'v1' when not specified.
   */
  cacheVersion?: string;

  /**
   * Cache key prefix.
   * Default to 'feature-flags' when not specified.
   */
  cachePrefix?: string;

  /**
   * Cached value time-to-live (TTL). Default is 5 minutes.
   */
  cacheTtl?: Duration;
};
