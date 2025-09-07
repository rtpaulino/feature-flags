import { Duration } from '@rtpaulino/duration';
import { afterEach, beforeEach, describe, it, TestContext } from 'node:test';
import * as z from 'zod';
import { InMemoryFeatureFlagsCache } from '../lib/cache/in-memory-feature-flags-cache';
import { FeatureFlagsConfig } from '../lib/config';
import { FEATURE_FLAGS_GLOBAL_KEY } from '../lib/constants';
import { FeatureFlags } from '../lib/feature-flags';
import { InMemoryFeatureFlagsStorage } from '../lib/storage/in-memory-feature-flags-storage';
import { Logger } from '../lib/types';

// Test schema
const testSchema = z.object({
  featureA: z.boolean(),
  featureB: z.object({
    enabled: z.boolean(),
    threshold: z.number(),
  }),
  featureC: z.string(),
});

type TestFlags = z.infer<typeof testSchema>;

describe('FeatureFlags', () => {
  let storage: InMemoryFeatureFlagsStorage;
  let cache: InMemoryFeatureFlagsCache;
  let logger: Logger;
  let logMessages: string[];
  let errorMessages: string[];
  let config: FeatureFlagsConfig<typeof testSchema>;
  let featureFlags: FeatureFlags<typeof testSchema>;

  const defaultFlags: TestFlags = {
    featureA: false,
    featureB: {
      enabled: false,
      threshold: 100,
    },
    featureC: 'default',
  };

  beforeEach(() => {
    storage = new InMemoryFeatureFlagsStorage();
    cache = new InMemoryFeatureFlagsCache();
    logMessages = [];
    errorMessages = [];

    logger = {
      log: (message: string) => logMessages.push(message),
      error: (message: string) => errorMessages.push(message),
    };

    config = {
      storage,
      namespace: 'test-app',
      defaultFlags,
      schema: testSchema,
      logger,
      cache,
      cacheVersion: 'v1',
      cachePrefix: 'feature-flags',
      cacheTtl: Duration.minutes(5),
    };

    featureFlags = new FeatureFlags(config);
  });

  afterEach(async () => {
    await cache.clear();
  });

  describe('constructor', () => {
    it('should initialize with provided config', (t: TestContext) => {
      const ff = new FeatureFlags(config);
      t.assert.ok(ff);
    });

    it('should use default cache when none provided', (t: TestContext) => {
      const configWithoutCache = { ...config };
      delete configWithoutCache.cache;
      const ff = new FeatureFlags(configWithoutCache);
      t.assert.ok(ff);
    });

    it('should use default cache version when none provided', (t: TestContext) => {
      const configWithoutVersion = { ...config };
      delete configWithoutVersion.cacheVersion;
      const ff = new FeatureFlags(configWithoutVersion);
      t.assert.ok(ff);
    });

    it('should use default cache prefix when none provided', (t: TestContext) => {
      const configWithoutPrefix = { ...config };
      delete configWithoutPrefix.cachePrefix;
      const ff = new FeatureFlags(configWithoutPrefix);
      t.assert.ok(ff);
    });

    it('should use default cache TTL when none provided', (t: TestContext) => {
      const configWithoutTtl = { ...config };
      delete configWithoutTtl.cacheTtl;
      const ff = new FeatureFlags(configWithoutTtl);
      t.assert.ok(ff);
    });
  });

  describe('get', () => {
    it('should return default flags when no data is stored', async (t: TestContext) => {
      const result = await featureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
    });

    it('should return stored flags when valid data exists', async (t: TestContext) => {
      const storedFlags: TestFlags = {
        featureA: true,
        featureB: {
          enabled: true,
          threshold: 200,
        },
        featureC: 'production',
      };

      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, storedFlags);

      const result = await featureFlags.get();
      t.assert.deepStrictEqual(result, storedFlags);
    });

    it('should return flags for specific key when provided', async (t: TestContext) => {
      const storedFlags: TestFlags = {
        featureA: true,
        featureB: {
          enabled: true,
          threshold: 300,
        },
        featureC: 'staging',
      };

      await storage.save('test-app', 'staging', storedFlags);

      const result = await featureFlags.get('staging');
      t.assert.deepStrictEqual(result, storedFlags);
    });

    it('should use cache for subsequent calls', async (t: TestContext) => {
      const storedFlags: TestFlags = {
        featureA: true,
        featureB: {
          enabled: true,
          threshold: 250,
        },
        featureC: 'cached',
      };

      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, storedFlags);

      // First call - should load from storage
      const result1 = await featureFlags.get();
      t.assert.deepStrictEqual(result1, storedFlags);

      // Modify storage to verify cache is used
      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, defaultFlags);

      // Second call - should return cached value, not modified storage value
      const result2 = await featureFlags.get();
      t.assert.deepStrictEqual(result2, storedFlags);
    });

    it('should return default flags when stored data fails schema validation', async (t: TestContext) => {
      const invalidFlags = {
        featureA: 'invalid-boolean', // Should be boolean
        featureB: {
          enabled: true,
          threshold: 'invalid-number', // Should be number
        },
        featureC: 123, // Should be string
      };

      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, invalidFlags);

      const result = await featureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
    });

    it('should return default flags when storage throws an error', async (t: TestContext) => {
      // Create a storage that throws an error
      const errorStorage = {
        async load(): Promise<unknown> {
          throw new Error('Storage error');
        },
        async save(): Promise<void> {
          // Not used in this test
        },
      };

      const errorConfig = { ...config, storage: errorStorage };
      const errorFeatureFlags = new FeatureFlags(errorConfig);

      const result = await errorFeatureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
      t.assert.ok(errorMessages.length > 0);
      t.assert.ok(errorMessages[0].includes('Error getting feature flags'));
    });

    it('should log errors when logger is provided', async (t: TestContext) => {
      const errorStorage = {
        async load(): Promise<unknown> {
          throw new Error('Test storage error');
        },
        async save(): Promise<void> {
          // Not used in this test
        },
      };

      const errorConfig = { ...config, storage: errorStorage };
      const errorFeatureFlags = new FeatureFlags(errorConfig);

      await errorFeatureFlags.get();

      t.assert.ok(errorMessages.length > 0);
      t.assert.ok(errorMessages[0].includes('Error getting feature flags'));
      t.assert.ok(errorMessages[0].includes('Test storage error'));
    });

    it('should not log errors when no logger is provided', async (t: TestContext) => {
      const errorStorage = {
        async load(): Promise<unknown> {
          throw new Error('Test storage error');
        },
        async save(): Promise<void> {
          // Not used in this test
        },
      };

      const configWithoutLogger = { ...config, storage: errorStorage };
      delete configWithoutLogger.logger;
      const errorFeatureFlags = new FeatureFlags(configWithoutLogger);

      const result = await errorFeatureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
      // Should not throw an error, just return defaults silently
    });

    it('should handle null values from storage gracefully', async (t: TestContext) => {
      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, null);

      const result = await featureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
    });

    it('should handle undefined values from storage gracefully', async (t: TestContext) => {
      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, undefined);

      const result = await featureFlags.get();
      t.assert.deepStrictEqual(result, defaultFlags);
    });

    it('should use correct cache key format', async (t: TestContext) => {
      const storedFlags: TestFlags = {
        featureA: true,
        featureB: {
          enabled: true,
          threshold: 150,
        },
        featureC: 'test-cache-key',
      };

      await storage.save('test-app', 'custom-key', storedFlags);

      // Get flags with custom key
      const result = await featureFlags.get('custom-key');
      t.assert.deepStrictEqual(result, storedFlags);

      // Verify cache key format by checking if it's cached
      // The cache key should be: feature-flags/test-app:v1:custom-key
      const cacheKey = 'feature-flags/test-app:v1:custom-key';
      const cachedValue = await cache.get(cacheKey);
      t.assert.deepStrictEqual(cachedValue, storedFlags);
    });

    it('should work with different namespaces', async (t: TestContext) => {
      const namespace1Config = { ...config, namespace: 'app1' };
      const namespace2Config = { ...config, namespace: 'app2' };

      const ff1 = new FeatureFlags(namespace1Config);
      const ff2 = new FeatureFlags(namespace2Config);

      const flags1: TestFlags = {
        featureA: true,
        featureB: { enabled: true, threshold: 100 },
        featureC: 'app1',
      };

      const flags2: TestFlags = {
        featureA: false,
        featureB: { enabled: false, threshold: 200 },
        featureC: 'app2',
      };

      await storage.save('app1', FEATURE_FLAGS_GLOBAL_KEY, flags1);
      await storage.save('app2', FEATURE_FLAGS_GLOBAL_KEY, flags2);

      const result1 = await ff1.get();
      const result2 = await ff2.get();

      t.assert.deepStrictEqual(result1, flags1);
      t.assert.deepStrictEqual(result2, flags2);
    });

    it('should work with different cache versions', async (t: TestContext) => {
      const v1Config = { ...config, cacheVersion: 'v1' };
      const v2Config = { ...config, cacheVersion: 'v2' };

      const ffV1 = new FeatureFlags(v1Config);
      const ffV2 = new FeatureFlags(v2Config);

      const storedFlags: TestFlags = {
        featureA: true,
        featureB: { enabled: true, threshold: 100 },
        featureC: 'versioned',
      };

      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, storedFlags);

      // Both should get the same flags from storage
      const resultV1 = await ffV1.get();
      const resultV2 = await ffV2.get();

      t.assert.deepStrictEqual(resultV1, storedFlags);
      t.assert.deepStrictEqual(resultV2, storedFlags);

      // But they should have different cache keys
      const cacheKeyV1 = 'feature-flags/test-app:v1:__GLOBAL__';
      const cacheKeyV2 = 'feature-flags/test-app:v2:__GLOBAL__';

      const cachedV1 = await cache.get(cacheKeyV1);
      const cachedV2 = await cache.get(cacheKeyV2);

      t.assert.deepStrictEqual(cachedV1, storedFlags);
      t.assert.deepStrictEqual(cachedV2, storedFlags);
    });

    it('should work with different cache prefixes', async (t: TestContext) => {
      const customPrefixConfig = { ...config, cachePrefix: 'custom-flags' };
      const ffCustom = new FeatureFlags(customPrefixConfig);

      const storedFlags: TestFlags = {
        featureA: true,
        featureB: { enabled: true, threshold: 100 },
        featureC: 'custom-prefix',
      };

      await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, storedFlags);

      const result = await ffCustom.get();
      t.assert.deepStrictEqual(result, storedFlags);

      // Verify the custom cache prefix is used
      const customCacheKey = 'custom-flags/test-app:v1:__GLOBAL__';
      const cachedValue = await cache.get(customCacheKey);
      t.assert.deepStrictEqual(cachedValue, storedFlags);
    });

    it('should respect cache TTL', async (t: TestContext) => {
      let currentTime = 1000;
      const originalDateNow = Date.now;
      Date.now = () => currentTime;

      try {
        const shortTtlConfig = { ...config, cacheTtl: Duration.seconds(1) };
        const ffShortTtl = new FeatureFlags(shortTtlConfig);

        const storedFlags: TestFlags = {
          featureA: true,
          featureB: { enabled: true, threshold: 100 },
          featureC: 'ttl-test',
        };

        await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, storedFlags);

        // First call - loads from storage and caches
        const result1 = await ffShortTtl.get();
        t.assert.deepStrictEqual(result1, storedFlags);

        // Update storage
        const updatedFlags: TestFlags = {
          featureA: false,
          featureB: { enabled: false, threshold: 200 },
          featureC: 'updated',
        };
        await storage.save('test-app', FEATURE_FLAGS_GLOBAL_KEY, updatedFlags);

        // Second call within TTL - should return cached value
        const result2 = await ffShortTtl.get();
        t.assert.deepStrictEqual(result2, storedFlags);

        // Move time forward past TTL
        currentTime += 2000; // 2 seconds later
        Date.now = () => currentTime;

        // Third call after TTL - should return updated value from storage
        const result3 = await ffShortTtl.get();
        t.assert.deepStrictEqual(result3, updatedFlags);
      } finally {
        Date.now = originalDateNow;
      }
    });
  });
});
