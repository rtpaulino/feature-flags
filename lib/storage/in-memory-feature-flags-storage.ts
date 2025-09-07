import { FeatureFlagsStorage } from './feature-flags-storage';

export class InMemoryFeatureFlagsStorage implements FeatureFlagsStorage {
  private data = new Map<string, unknown>();

  private buildKey(namespace: string, key: string) {
    return `${namespace}:${key}`;
  }

  async load(namespace: string, key: string): Promise<unknown> {
    const _key = this.buildKey(namespace, key);

    if (this.data.has(_key)) {
      return this.data.get(_key);
    } else {
      return null;
    }
  }

  async save(namespace: string, key: string, value: unknown): Promise<void> {
    this.data.set(this.buildKey(namespace, key), value);
  }
}
