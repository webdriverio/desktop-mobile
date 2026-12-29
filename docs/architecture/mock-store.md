# MockStore Singleton

Each service maintains a `mockStore` singleton that tracks all active mocks for bulk operations and auto-updates.

## Pattern

```typescript
class ServiceMockStore {
  #mockFns = new Map<string, ServiceMock>();

  setMock(mock: ServiceMock): ServiceMock;
  getMock(mockId: string): ServiceMock; // throws if not found
  getMocks(): [string, ServiceMock][]; // all entries
  deleteMock(mockId: string): boolean;
  clear(): void;
}

const mockStore = new ServiceMockStore();
export default mockStore;
```

## Usage

- `setMock()` — called when `browser.<framework>.mock()` creates a new mock
- `getMocks()` — used by `updateAllMocks()` to sync all mocks after DOM interactions
- `clear()` — called in `afterSession` so stale mocks don't carry into the next session

## Bulk Operations

These iterate the store and operate on each mock:

- `clearAllMocks()` — calls `mockClear()` on each mock
- `resetAllMocks()` — calls `mockReset()` on each mock
- `restoreAllMocks()` — calls `mockRestore()` on each mock

All three use `runBulkMockOp` from `@wdio/native-utils`, and match an optional `target` with its `targetMatcher`. To match in the app instead, send `targetPattern(target).source`. `runBulkMockOp` tries every matching mock, and if any fail, throws one `AggregateError` that lists them all.

## Keeping the outer mock in step with the app

Each mock method makes an app call, then updates the outer mock:

- `mockClear` and `mockReset` update the outer mock only after the app call succeeds. If they cleared it first and the app call failed, the app would still hold the calls, and the next `update()` would copy them back.
- `mockRestore` removes the mock from the store even when the app call fails, so the next `mock()` starts fresh. Electron's native mode and React Native remove it only after the app call succeeds, because a failed restore leaves the spy installed.
- Tauri also removes a mock from the store the first time `update`, `mockClear`, `mockReset` or `mockRestore` finds the window it was created in closed. From then on, those four skip the app, so `mockClear` and `mockReset` clear the outer mock alone. The setters still throw, and leave the mock in the store.

## Rules

- Store key is the mock name (e.g. `electron.dialog.showOpenDialog` or `tauri.invoke`)
- Always `clear()` in session cleanup to prevent leaks across retries
- If the app outlives the session, as it does with an embedded driver, reset its inner mocks in the next session's `before`. By `afterSession` it's too late to reach the app
- `getMock()` throws if mock not found — never return undefined
