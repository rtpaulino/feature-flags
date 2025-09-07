# Unit Tests

- Tests should be created under folder `test` following the same folder structure as `lib`.
- Test files should have the same name as the file they are testing, with `.spec.ts` suffix.
- Use built-in Node's Test Runner.

## Example of a test file

```ts
import { describe, it, expect, TestContext } from 'node:test';

describe('NameOfTheClassOrModule', () => {
  describe('methodName', () => {
    it('should do something', (t: TestContext) => {
      t.assert.strictEqual(true, true);
    });
  });
});
```
