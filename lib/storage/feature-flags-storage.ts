export interface FeatureFlagsStorage {
  load(namespace: string, key: string): Promise<unknown>;
  save(namespace: string, key: string, value: unknown): Promise<void>;
}
