import { beforeEach, describe, it, TestContext } from 'node:test';
import { InMemoryFeatureFlagsStorage } from '../../lib/storage/in-memory-feature-flags-storage';

describe('InMemoryFeatureFlagsStorage', () => {
  let storage: InMemoryFeatureFlagsStorage;

  beforeEach(() => {
    storage = new InMemoryFeatureFlagsStorage();
  });

  describe('load', () => {
    it('should return null for non-existent key', async (t: TestContext) => {
      const result = await storage.load('namespace1', 'nonexistent');
      t.assert.strictEqual(result, null);
    });

    it('should return stored value for existing key', async (t: TestContext) => {
      const testValue = { enabled: true, config: { threshold: 100 } };
      await storage.save('namespace1', 'feature1', testValue);

      const result = await storage.load('namespace1', 'feature1');
      t.assert.deepStrictEqual(result, testValue);
    });

    it('should return null when key exists in different namespace', async (t: TestContext) => {
      const testValue = { enabled: true };
      await storage.save('namespace1', 'feature1', testValue);

      const result = await storage.load('namespace2', 'feature1');
      t.assert.strictEqual(result, null);
    });

    it('should handle different value types correctly', async (t: TestContext) => {
      // Test string value
      await storage.save('namespace1', 'stringKey', 'test string');
      const stringResult = await storage.load('namespace1', 'stringKey');
      t.assert.strictEqual(stringResult, 'test string');

      // Test number value
      await storage.save('namespace1', 'numberKey', 42);
      const numberResult = await storage.load('namespace1', 'numberKey');
      t.assert.strictEqual(numberResult, 42);

      // Test boolean value
      await storage.save('namespace1', 'booleanKey', true);
      const booleanResult = await storage.load('namespace1', 'booleanKey');
      t.assert.strictEqual(booleanResult, true);

      // Test null value
      await storage.save('namespace1', 'nullKey', null);
      const nullResult = await storage.load('namespace1', 'nullKey');
      t.assert.strictEqual(nullResult, null);

      // Test undefined value
      await storage.save('namespace1', 'undefinedKey', undefined);
      const undefinedResult = await storage.load('namespace1', 'undefinedKey');
      t.assert.strictEqual(undefinedResult, undefined);

      // Test array value
      const arrayValue = [1, 2, 3];
      await storage.save('namespace1', 'arrayKey', arrayValue);
      const arrayResult = await storage.load('namespace1', 'arrayKey');
      t.assert.deepStrictEqual(arrayResult, arrayValue);

      // Test object value
      const objectValue = { nested: { prop: 'value' } };
      await storage.save('namespace1', 'objectKey', objectValue);
      const objectResult = await storage.load('namespace1', 'objectKey');
      t.assert.deepStrictEqual(objectResult, objectValue);
    });
  });

  describe('save', () => {
    it('should store value that can be retrieved', async (t: TestContext) => {
      const testValue = { enabled: false, rollout: 50 };
      await storage.save('namespace1', 'feature1', testValue);

      const result = await storage.load('namespace1', 'feature1');
      t.assert.deepStrictEqual(result, testValue);
    });

    it('should overwrite existing value', async (t: TestContext) => {
      const initialValue = { enabled: true };
      const updatedValue = { enabled: false, newProp: 'test' };

      await storage.save('namespace1', 'feature1', initialValue);
      await storage.save('namespace1', 'feature1', updatedValue);

      const result = await storage.load('namespace1', 'feature1');
      t.assert.deepStrictEqual(result, updatedValue);
    });

    it('should handle multiple namespaces independently', async (t: TestContext) => {
      const value1 = { enabled: true };
      const value2 = { enabled: false };

      await storage.save('namespace1', 'feature1', value1);
      await storage.save('namespace2', 'feature1', value2);

      const result1 = await storage.load('namespace1', 'feature1');
      const result2 = await storage.load('namespace2', 'feature1');

      t.assert.deepStrictEqual(result1, value1);
      t.assert.deepStrictEqual(result2, value2);
    });

    it('should handle special characters in namespace and key', async (t: TestContext) => {
      const testValue = { test: true };
      const specialNamespace = 'namespace-with:special@chars';
      const specialKey = 'key-with:special@chars';

      await storage.save(specialNamespace, specialKey, testValue);
      const result = await storage.load(specialNamespace, specialKey);

      t.assert.deepStrictEqual(result, testValue);
    });

    it('should handle empty strings as namespace and key', async (t: TestContext) => {
      const testValue = { empty: true };

      await storage.save('', '', testValue);
      const result = await storage.load('', '');

      t.assert.deepStrictEqual(result, testValue);
    });
  });

  describe('namespace isolation', () => {
    it('should maintain separate storage for different namespaces', async (t: TestContext) => {
      const namespace1Value = { feature: 'namespace1' };
      const namespace2Value = { feature: 'namespace2' };
      const namespace3Value = { feature: 'namespace3' };

      // Save same key in different namespaces
      await storage.save('ns1', 'sameKey', namespace1Value);
      await storage.save('ns2', 'sameKey', namespace2Value);
      await storage.save('ns3', 'sameKey', namespace3Value);

      // Verify each namespace returns its own value
      const result1 = await storage.load('ns1', 'sameKey');
      const result2 = await storage.load('ns2', 'sameKey');
      const result3 = await storage.load('ns3', 'sameKey');

      t.assert.deepStrictEqual(result1, namespace1Value);
      t.assert.deepStrictEqual(result2, namespace2Value);
      t.assert.deepStrictEqual(result3, namespace3Value);
    });

    it('should allow same key names in same namespace for different keys', async (t: TestContext) => {
      const value1 = { id: 1 };
      const value2 = { id: 2 };

      await storage.save('namespace1', 'key1', value1);
      await storage.save('namespace1', 'key2', value2);

      const result1 = await storage.load('namespace1', 'key1');
      const result2 = await storage.load('namespace1', 'key2');

      t.assert.deepStrictEqual(result1, value1);
      t.assert.deepStrictEqual(result2, value2);
    });
  });

  describe('async behavior', () => {
    it('should handle concurrent operations correctly', async (t: TestContext) => {
      const values = Array.from({ length: 10 }, (_, i) => ({
        id: i,
        enabled: i % 2 === 0,
      }));

      // Save multiple values concurrently
      const savePromises = values.map((value, index) =>
        storage.save('concurrent', `key${index}`, value),
      );
      await Promise.all(savePromises);

      // Load multiple values concurrently
      const loadPromises = values.map((_, index) =>
        storage.load('concurrent', `key${index}`),
      );
      const results = await Promise.all(loadPromises);

      // Verify all values were stored and retrieved correctly
      results.forEach((result, index) => {
        t.assert.deepStrictEqual(result, values[index]);
      });
    });
  });
});
