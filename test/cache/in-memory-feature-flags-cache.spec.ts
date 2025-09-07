import { Duration } from '@rtpaulino/duration';
import { afterEach, beforeEach, describe, it, TestContext } from 'node:test';
import { InMemoryFeatureFlagsCache } from '../../lib/cache/in-memory-feature-flags-cache';

describe('InMemoryFeatureFlagsCache', () => {
  let cache: InMemoryFeatureFlagsCache;
  let originalDateNow: typeof Date.now;

  beforeEach(() => {
    cache = new InMemoryFeatureFlagsCache();
    originalDateNow = Date.now;
  });

  afterEach(() => {
    Date.now = originalDateNow;
  });

  describe('get', () => {
    it('should return null for non-existent key', async (t: TestContext) => {
      const result = await cache.get('nonexistent');
      t.assert.strictEqual(result, null);
    });

    it('should return stored value for existing key', async (t: TestContext) => {
      const testValue = { enabled: true, config: { threshold: 100 } };
      await cache.set('feature1', testValue);

      const result = await cache.get('feature1');
      t.assert.deepStrictEqual(result, testValue);
    });

    it('should return null for expired key', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      const ttl = Duration.seconds(5);
      await cache.set('feature1', true, ttl);

      // Move time forward past expiration
      currentTime = 1000 + 6000; // 6 seconds later
      Date.now = () => currentTime;

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, null);
    });

    it('should return value for non-expired key', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      const ttl = Duration.seconds(10);
      await cache.set('feature1', 'test-value', ttl);

      // Move time forward but not past expiration
      currentTime = 1000 + 5000; // 5 seconds later
      Date.now = () => currentTime;

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'test-value');
    });
  });

  describe('set', () => {
    it('should store value without TTL', async (t: TestContext) => {
      const testValue = { flag: 'enabled' };
      await cache.set('feature1', testValue);

      const result = await cache.get('feature1');
      t.assert.deepStrictEqual(result, testValue);
    });

    it('should store value with TTL', async (t: TestContext) => {
      const currentTime = 1000;
      Date.now = () => currentTime;

      const ttl = Duration.minutes(5);
      await cache.set('feature1', 'test-value', ttl);

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'test-value');
    });

    it('should overwrite existing value', async (t: TestContext) => {
      await cache.set('feature1', 'first-value');
      await cache.set('feature1', 'second-value');

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'second-value');
    });

    it('should store different types of values', async (t: TestContext) => {
      // String
      await cache.set('string-key', 'hello world');
      t.assert.strictEqual(await cache.get('string-key'), 'hello world');

      // Number
      await cache.set('number-key', 42);
      t.assert.strictEqual(await cache.get('number-key'), 42);

      // Boolean
      await cache.set('boolean-key', true);
      t.assert.strictEqual(await cache.get('boolean-key'), true);

      // Object
      const obj = { prop1: 'value1', prop2: 123 };
      await cache.set('object-key', obj);
      t.assert.deepStrictEqual(await cache.get('object-key'), obj);

      // Array
      const arr = [1, 2, 3, 'test'];
      await cache.set('array-key', arr);
      t.assert.deepStrictEqual(await cache.get('array-key'), arr);

      // null
      await cache.set('null-key', null);
      t.assert.strictEqual(await cache.get('null-key'), null);

      // undefined
      await cache.set('undefined-key', undefined);
      t.assert.strictEqual(await cache.get('undefined-key'), undefined);
    });

    it('should handle zero TTL', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      const ttl = Duration.seconds(0);
      await cache.set('feature1', 'test-value', ttl);

      // At the exact same time, it should still be valid
      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'test-value');

      // 1ms later, it should be expired
      currentTime = 1001;
      Date.now = () => currentTime;

      const expiredResult = await cache.get('feature1');
      t.assert.strictEqual(expiredResult, null);
    });
  });

  describe('clear', () => {
    it('should remove all cached items', async (t: TestContext) => {
      await cache.set('feature1', 'value1');
      await cache.set('feature2', 'value2');
      await cache.set('feature3', 'value3');

      // Verify items are stored
      t.assert.strictEqual(await cache.get('feature1'), 'value1');
      t.assert.strictEqual(await cache.get('feature2'), 'value2');
      t.assert.strictEqual(await cache.get('feature3'), 'value3');

      await cache.clear();

      // Verify all items are removed
      t.assert.strictEqual(await cache.get('feature1'), null);
      t.assert.strictEqual(await cache.get('feature2'), null);
      t.assert.strictEqual(await cache.get('feature3'), null);
    });

    it('should work on empty cache', async (t: TestContext) => {
      await cache.clear();
      // Should not throw and cache should remain empty
      t.assert.strictEqual(await cache.get('any-key'), null);
    });
  });

  describe('TTL behavior', () => {
    it('should handle multiple items with different TTLs', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      await cache.set('short-ttl', 'value1', Duration.seconds(2));
      await cache.set('long-ttl', 'value2', Duration.seconds(10));
      await cache.set('no-ttl', 'value3');

      // Move time forward by 3 seconds
      currentTime = 1000 + 3000;
      Date.now = () => currentTime;

      t.assert.strictEqual(await cache.get('short-ttl'), null);
      t.assert.strictEqual(await cache.get('long-ttl'), 'value2');
      t.assert.strictEqual(await cache.get('no-ttl'), 'value3');
    });

    it('should handle exact expiration time', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      const ttl = Duration.seconds(5);
      await cache.set('feature1', 'test-value', ttl);

      // Move time to exact expiration time
      currentTime = 1000 + 5000;
      Date.now = () => currentTime;

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'test-value');

      // Move time 1ms past expiration time
      currentTime = 1000 + 5001;
      Date.now = () => currentTime;

      const expiredResult = await cache.get('feature1');
      t.assert.strictEqual(expiredResult, null);
    });

    it('should handle very large TTL values', async (t: TestContext) => {
      const currentTime = 1000;
      Date.now = () => currentTime;

      const largeTtl = Duration.days(365); // 1 year
      await cache.set('feature1', 'test-value', largeTtl);

      const result = await cache.get('feature1');
      t.assert.strictEqual(result, 'test-value');
    });
  });

  describe('edge cases', () => {
    it('should handle empty string keys', async (t: TestContext) => {
      await cache.set('', 'empty-key-value');
      t.assert.strictEqual(await cache.get(''), 'empty-key-value');
    });

    it('should handle special characters in keys', async (t: TestContext) => {
      const specialKey = 'key-with-@#$%^&*()_+-=[]{}|;:,.<>?';
      await cache.set(specialKey, 'special-value');
      t.assert.strictEqual(await cache.get(specialKey), 'special-value');
    });

    it('should handle unicode keys', async (t: TestContext) => {
      const unicodeKey = 'key-with-émojis-🚀-and-中文';
      await cache.set(unicodeKey, 'unicode-value');
      t.assert.strictEqual(await cache.get(unicodeKey), 'unicode-value');
    });

    it('should maintain separate values for similar keys', async (t: TestContext) => {
      await cache.set('feature', 'value1');
      await cache.set('feature1', 'value2');
      await cache.set('feature_', 'value3');

      t.assert.strictEqual(await cache.get('feature'), 'value1');
      t.assert.strictEqual(await cache.get('feature1'), 'value2');
      t.assert.strictEqual(await cache.get('feature_'), 'value3');
    });
  });

  describe('integration scenarios', () => {
    it('should handle rapid get/set operations', async (t: TestContext) => {
      const operations = [];

      // Perform multiple operations in sequence
      for (let i = 0; i < 100; i++) {
        operations.push(cache.set(`key${i}`, `value${i}`));
      }

      await Promise.all(operations);

      // Verify all values are stored correctly
      for (let i = 0; i < 100; i++) {
        const result = await cache.get(`key${i}`);
        t.assert.strictEqual(result, `value${i}`);
      }
    });

    it('should handle mixed TTL and non-TTL operations', async (t: TestContext) => {
      let currentTime = 1000;
      Date.now = () => currentTime;

      await cache.set('persistent1', 'value1');
      await cache.set('temporary1', 'value2', Duration.seconds(5));
      await cache.set('persistent2', 'value3');
      await cache.set('temporary2', 'value4', Duration.seconds(3));

      // Move time forward by 4 seconds
      currentTime = 1000 + 4000;
      Date.now = () => currentTime;

      t.assert.strictEqual(await cache.get('persistent1'), 'value1');
      t.assert.strictEqual(await cache.get('temporary1'), 'value2');
      t.assert.strictEqual(await cache.get('persistent2'), 'value3');
      t.assert.strictEqual(await cache.get('temporary2'), null);
    });
  });
});
