import { DataWrapper } from '@rtpaulino/data-wrapper';
import { Duration } from '@rtpaulino/duration';
import * as z from 'zod';
import { FeatureFlagsCache } from './cache/feature-flags-cache';
import { InMemoryFeatureFlagsCache } from './cache/in-memory-feature-flags-cache';
import { FeatureFlagsConfig } from './config';
import { FEATURE_FLAGS_GLOBAL_KEY } from './constants';
import { FeatureFlagsStorage } from './storage/feature-flags-storage';

export class FeatureFlags<T extends z.ZodObject> {
  private readonly storage: FeatureFlagsStorage;
  private readonly cache: FeatureFlagsCache;
  private readonly cacheVersion: string;
  private readonly cachePrefix: string;
  private readonly cacheTtl: Duration;

  constructor(private readonly config: FeatureFlagsConfig<T>) {
    this.storage = config.storage;
    this.cache = config.cache ?? new InMemoryFeatureFlagsCache();
    this.cacheVersion = config.cacheVersion ?? 'v1';
    this.cachePrefix = config.cachePrefix ?? 'feature-flags';
    this.cacheTtl = config.cacheTtl ?? Duration.minutes(5);
  }

  async get(key = FEATURE_FLAGS_GLOBAL_KEY): Promise<z.infer<T>> {
    try {
      const cacheKey = `${this.cachePrefix}/${this.config.namespace}:${this.cacheVersion}:${key}`;
      const rawValue = await this.cached(cacheKey, () =>
        this.storage.load(this.config.namespace, key),
      );
      return (
        new DataWrapper(rawValue)
          .withDefault(this.config.defaultFlags)
          .parseZod(this.config.schema) ?? this.config.defaultFlags
      );
    } catch (err) {
      this.config.logger?.error(
        `Error getting feature flags. Falling back to default flags. Details: ${err.stack}`,
      );
      return this.config.defaultFlags;
    }
  }

  private async cached(
    key: string,
    fetch: () => Promise<unknown>,
  ): Promise<unknown> {
    let rawValue = await this.cache.get(key);
    if (rawValue == null) {
      rawValue = await fetch();
      await this.cache.set(key, rawValue, this.cacheTtl);
    }
    return rawValue;
  }
}
