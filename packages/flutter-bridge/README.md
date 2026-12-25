# wdio_flutter

The Dart side of [`@wdio/flutter-service`](https://www.npmjs.com/package/@wdio/flutter-service)'s `browser.flutter.mock()` and `browser.flutter.execute()`.

Dart can't replace a function at runtime, and the service doesn't run Dart code you pass it, so your app takes part: it routes the functions you want to mock through `wdioRegistry`, registers the handlers `execute` calls on `wdioHandlers`, and calls `enableWdioMocking()` at startup. The service drives these over the Dart VM Service, through `ext.wdio.*` service extensions.

The package is plain Dart, using only `dart:developer`, so it works in any Flutter app.

## Setup

`wdio_flutter` isn't on pub.dev yet ([#479](https://github.com/webdriverio/desktop-mobile/issues/479)). Until it is, add it from this repository:

```yaml
dependencies:
  wdio_flutter:
    git:
      url: https://github.com/webdriverio/desktop-mobile
      path: packages/flutter-bridge
```

Enable it in `main()`, after `enableFlutterDriverExtension()`, which initialises Flutter's binding, and before `runApp()`:

```dart
import 'package:flutter/material.dart';
import 'package:flutter_driver/driver_extension.dart';
import 'package:wdio_flutter/wdio_flutter.dart';

void main() {
  enableFlutterDriverExtension();
  enableWdioMocking();
  runApp(const MyApp());
}
```

## Making a Function Mockable

Route the function through the registry, under the name tests will mock it by:

```dart
class GreetingService {
  Future<String> greet(String name) =>
      wdioRegistry.interceptAsync('GreetingService.greet', [name], () async => 'hello $name');
}
```

A test can then mock it:

```js
const greet = await browser.flutter.mock('GreetingService.greet');
await greet.mockReturnValue('mocked');
// ...exercise the app...
await greet.update();
expect(greet.mock.calls).toHaveLength(1);
```

Tests can mock only the functions the app routes through the registry, not any function in the app.

Call arguments and recorded return values go to the test as JSON. A value that doesn't convert to JSON, such as an instance of your own class, is sent as its `toString()`. The call is still recorded, but compare strings, numbers, booleans, lists and maps for exact matches.

## Registering `execute` Handlers

`browser.flutter.execute()` calls handlers the app registers by name. Register them next to `enableWdioMocking()`:

```dart
void main() {
  enableFlutterDriverExtension();
  enableWdioMocking();
  wdioHandlers.register('readCounter', () => counter);
  wdioHandlers.register('add', (int a, int b) => a + b);
  wdioHandlers.register('loadUser', (String id) async => fetchUser(id));
  runApp(const MyApp());
}
```

```js
// Arguments are sent as JSON; a handler's Future is awaited
await browser.flutter.execute('readCounter'); // 0
await browser.flutter.execute('add', 2, 3); // 5
await browser.flutter.execute('loadUser', 'u1');
```

A name with no handler throws an error that lists the registered handlers. `execute` never runs the name as Dart, even with `flutter attach`, so register a handler for anything you want a test to do.
