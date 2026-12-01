# React Native E2E Test App

A counter app that `@wdio/react-native-service`'s E2E suite runs on Android and iOS.

## How CI builds it

Only the app's source is committed. CI generates a stock app with `npx @react-native-community/cli init`, at the `rn-version` input of the React Native workflows, and copies this fixture's `App.tsx` over it. `App.tsx` imports only React Native itself, so the stock project builds it unchanged.

Nothing installs this directory's `package.json`. It records the React Native version CI builds, and `test/scripts/react-native-version-sync.spec.ts` checks that it matches `rn-version`, so bump them together.

## Selectors

Each element has a `testID`, and on Android an `accessibilityLabel` too. Find them by accessibility id, such as `$('~counter')`, on either platform. iOS gets no `accessibilityLabel` because it would replace the counter's text.

| Id                 | Element                 |
| ------------------ | ----------------------- |
| `app-title`        | Title text              |
| `counter`          | The current count       |
| `increment-button` | `+`                     |
| `decrement-button` | `−`                     |
| `reset-button`     | `Reset`                 |
| `status`           | Last-action status line |

## Hooks for `execute`, `mock` and `emitEvent`

- `globalThis.greet(name)` is a plain function in the Hermes runtime, for testing `browser.reactNative.execute` and `browser.reactNative.mock('greet')`.
- A `DeviceEventEmitter` listener for `wdio:setCount` sets the counter, for testing `browser.reactNative.emitEvent('wdio:setCount', n)`.

## Running Locally

Generate the app as CI does, with the `rn-version` and `rn-cli-version` defaults in `.github/workflows/_ci-e2e-react-native.reusable.yml`. Put it outside the repo, away from the monorepo's `node_modules`. From the repo root, for Android, with an emulator booted:

```bash
export RN_BUILD_DIR="$(cd .. && pwd)/rn-build"
npx @react-native-community/cli@<rn-cli-version> init ReactNativeE2EApp --version <rn-version> \
  --directory "$RN_BUILD_DIR" --skip-git-init --pm npm --install-pods false
cp fixtures/e2e-apps/react-native/App.tsx "$RN_BUILD_DIR/App.tsx"
(cd "$RN_BUILD_DIR/android" && ./gradlew assembleDebug)
pnpm --filter @repo/e2e test:e2e:react-native
```

With `RN_BUILD_DIR` set, the suite finds the app there and the service starts Metro for the run. For iOS, run `pod install` in `$RN_BUILD_DIR/ios` and build for the simulator; `_ci-build-react-native-ios-app.reusable.yml` has the `xcodebuild` command.

`execute`, `mock` and `emitEvent` reach the app's JavaScript through the Hermes inspector, which Metro serves for debug builds. A release build without the inspector supports only finding and tapping native elements.
