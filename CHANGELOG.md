# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [@wdio/dioxus-bridge@2.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v2.0.0...wdio-dioxus-bridge@v2.1.0)

### Added

- **dioxus**: expose custom_head() helper and document custom head setup (PR [#885](https://github.com/webdriverio/desktop-mobile/pull/885))
- **dioxus**: make the window rect, maximize, minimize and fullscreen commands work (PR [#1333](https://github.com/webdriverio/desktop-mobile/pull/1333))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **dioxus**: keep running commands after a script that never settles (PR [#1326](https://github.com/webdriverio/desktop-mobile/pull/1326))
- **dioxus**: deprecate register_handler(), which never receives OS deeplinks (PR [#1344](https://github.com/webdriverio/desktop-mobile/pull/1344))

## [@wdio/dioxus-service@2.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0...wdio-dioxus-service@v2.1.0)

### Added

- **dioxus**: expose custom_head() helper and document custom head setup (PR [#885](https://github.com/webdriverio/desktop-mobile/pull/885))
- **dioxus**: make the window rect, maximize, minimize and fullscreen commands work (PR [#1333](https://github.com/webdriverio/desktop-mobile/pull/1333))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- remove unused code from the Tauri and Dioxus services (PR [#1323](https://github.com/webdriverio/desktop-mobile/pull/1323))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **dioxus**: stop an app that fails to start, even if it ignores SIGTERM (PR [#1371](https://github.com/webdriverio/desktop-mobile/pull/1371))
- **dioxus**: keep running commands after a script that never settles (PR [#1326](https://github.com/webdriverio/desktop-mobile/pull/1326))
- **dioxus**: deprecate register_handler(), which never receives OS deeplinks (PR [#1344](https://github.com/webdriverio/desktop-mobile/pull/1344))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **dioxus**: return undefined from string scripts in execute() (PR [#1347](https://github.com/webdriverio/desktop-mobile/pull/1347))
- **dioxus**: return the value of expression strings in execute() (PR [#1315](https://github.com/webdriverio/desktop-mobile/pull/1315))
- **dioxus**: use statusPollTimeout for the startup status requests (PR [#1322](https://github.com/webdriverio/desktop-mobile/pull/1322))
- **tauri,dioxus**: share one re-registration between concurrent mock() calls (PR [#1250](https://github.com/webdriverio/desktop-mobile/pull/1250) · closes [#1222](https://github.com/webdriverio/desktop-mobile/issues/1222))
- keep standalone log files separate across concurrent sessions (PR [#1285](https://github.com/webdriverio/desktop-mobile/pull/1285))
- **tauri,dioxus**: guard repeat mockRestore against removing a newer mock (PR [#1271](https://github.com/webdriverio/desktop-mobile/pull/1271))

## [wdio-dioxus-driver@1.1.2] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-driver@v1.1.1...wdio-dioxus-driver@v1.1.2)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

## [wdio-dioxus-embedded-driver@2.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-embedded-driver@v2.0.0...wdio-dioxus-embedded-driver@v2.1.0)

### Added

- **dioxus**: expose custom_head() helper and document custom head setup (PR [#885](https://github.com/webdriverio/desktop-mobile/pull/885))
- **dioxus**: make the window rect, maximize, minimize and fullscreen commands work (PR [#1333](https://github.com/webdriverio/desktop-mobile/pull/1333))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- move repo-wide checks out of test/scripts (PR [#1312](https://github.com/webdriverio/desktop-mobile/pull/1312))

### Fixed

- **tauri**: route Windows/WebView2 keyboard input through CDP for trusted events (PR [#620](https://github.com/webdriverio/desktop-mobile/pull/620))
- forget the keys a failed action left held in the embedded drivers (PR [#1328](https://github.com/webdriverio/desktop-mobile/pull/1328))
- **dioxus**: resolve element references nested in script arguments (PR [#1327](https://github.com/webdriverio/desktop-mobile/pull/1327))

## [wdio-dioxus@2.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus@v2.0.0...wdio-dioxus@v2.1.0)

### Added

- **dioxus**: expose custom_head() helper and document custom head setup (PR [#885](https://github.com/webdriverio/desktop-mobile/pull/885))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

## [@wdio/tauri-plugin@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v2.0.0...wdio-tauri-plugin@v2.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **tauri-plugin**: forward console.log at info level (PR [#1196](https://github.com/webdriverio/desktop-mobile/pull/1196) · closes [#1175](https://github.com/webdriverio/desktop-mobile/issues/1175))
- **tauri**: forward InvokeOptions to core.invoke for unmocked commands (PR [#1198](https://github.com/webdriverio/desktop-mobile/pull/1198) · closes [#1026](https://github.com/webdriverio/desktop-mobile/issues/1026))

## [@wdio/tauri-service@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0...wdio-tauri-service@v2.0.1)

### Changed

- **tauri**: decide the default driverProvider in one place (PR [#1324](https://github.com/webdriverio/desktop-mobile/pull/1324))
- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- remove unused code from the Tauri and Dioxus services (PR [#1323](https://github.com/webdriverio/desktop-mobile/pull/1323))
- **electron,tauri,electrobun**: say browser mode captures no app logs (PR [#1337](https://github.com/webdriverio/desktop-mobile/pull/1337))
- **electron**: read only new mock calls on each sync (PR [#1270](https://github.com/webdriverio/desktop-mobile/pull/1270))
- move repo-wide checks out of test/scripts (PR [#1312](https://github.com/webdriverio/desktop-mobile/pull/1312))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **tauri**: recover closed session windows on external drivers (PR [#1305](https://github.com/webdriverio/desktop-mobile/pull/1305))
- **native-core,tauri**: stop driver and CrabNebula backend on startup failure (PR [#1200](https://github.com/webdriverio/desktop-mobile/pull/1200))
- **tauri-plugin**: forward console.log at info level (PR [#1196](https://github.com/webdriverio/desktop-mobile/pull/1196) · closes [#1175](https://github.com/webdriverio/desktop-mobile/issues/1175))
- **tauri**: forward InvokeOptions to core.invoke for unmocked commands (PR [#1198](https://github.com/webdriverio/desktop-mobile/pull/1198) · closes [#1026](https://github.com/webdriverio/desktop-mobile/issues/1026))
- **tauri**: don't restart a multiremote app another worker is using (PR [#1319](https://github.com/webdriverio/desktop-mobile/pull/1319))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **tauri**: honor crabnebulaManageBackend: false in multiremote and statusPollTimeout on startup (PR [#1252](https://github.com/webdriverio/desktop-mobile/pull/1252))
- **tauri,dioxus**: share one re-registration between concurrent mock() calls (PR [#1250](https://github.com/webdriverio/desktop-mobile/pull/1250) · closes [#1222](https://github.com/webdriverio/desktop-mobile/issues/1222))
- **tauri**: run a script that throws once on the external providers, and reject with its own error (PR [#1293](https://github.com/webdriverio/desktop-mobile/pull/1293))
- keep standalone log files separate across concurrent sessions (PR [#1285](https://github.com/webdriverio/desktop-mobile/pull/1285))
- **tauri,dioxus**: guard repeat mockRestore against removing a newer mock (PR [#1271](https://github.com/webdriverio/desktop-mobile/pull/1271))
- **tauri**: use unique worker id per standalone session (PR [#1199](https://github.com/webdriverio/desktop-mobile/pull/1199))

## [tauri-plugin-wdio-webdriver@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/tauri-plugin-wdio-webdriver@v2.0.0...tauri-plugin-wdio-webdriver@v2.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- move repo-wide checks out of test/scripts (PR [#1312](https://github.com/webdriverio/desktop-mobile/pull/1312))

### Fixed

- **tauri**: route Windows/WebView2 keyboard input through CDP for trusted events (PR [#620](https://github.com/webdriverio/desktop-mobile/pull/620))
- forget the keys a failed action left held in the embedded drivers (PR [#1328](https://github.com/webdriverio/desktop-mobile/pull/1328))
- **tauri**: run scripts in a window reopened under the same label on Windows (PR [#1330](https://github.com/webdriverio/desktop-mobile/pull/1330))
- **tauri**: stop waiting for a script's result once the page has navigated (PR [#1332](https://github.com/webdriverio/desktop-mobile/pull/1332))
- **tauri-plugin-webdriver**: store found element references only after lookup succeeds (PR [#1338](https://github.com/webdriverio/desktop-mobile/pull/1338))

## [@wdio/flutter-service@1.0.0-next.9] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.8...wdio-flutter-service@v1.0.0-next.9)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **react-native,flutter**: throw a clear error in multiremote runs (PR [#1351](https://github.com/webdriverio/desktop-mobile/pull/1351))
- **react-native,flutter**: give each parallel worker a device that's free (PR [#1352](https://github.com/webdriverio/desktop-mobile/pull/1352))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **flutter**: drop the unsupported mock methods from the types (PR [#1313](https://github.com/webdriverio/desktop-mobile/pull/1313))
- **flutter**: reject withImplementation() instead of ignoring it in the app (PR [#1310](https://github.com/webdriverio/desktop-mobile/pull/1310))

## [@wdio/electrobun-service@0.5.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.4.0...wdio-electrobun-service@v0.5.0)

### Added

- **electrobun**: add mock.withImplementation (PR [#1163](https://github.com/webdriverio/desktop-mobile/pull/1163))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- **electron,tauri,electrobun**: say browser mode captures no app logs (PR [#1337](https://github.com/webdriverio/desktop-mobile/pull/1337))
- move repo-wide checks out of test/scripts (PR [#1312](https://github.com/webdriverio/desktop-mobile/pull/1312))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **electrobun**: keep each mock in the window it was created in (PR [#1331](https://github.com/webdriverio/desktop-mobile/pull/1331))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **electrobun**: notice windows that open or close during a test (PR [#1329](https://github.com/webdriverio/desktop-mobile/pull/1329))
- **native-spy,electron,electrobun,react-native**: read mock values the same way in every service (PR [#1306](https://github.com/webdriverio/desktop-mobile/pull/1306))
- **electron,electrobun,react-native**: return NaN, Infinity, -0 and BigInt results from execute() (PR [#1325](https://github.com/webdriverio/desktop-mobile/pull/1325))
- **electrobun**: install browser-mode API errors and resolve app per worker (PR [#1339](https://github.com/webdriverio/desktop-mobile/pull/1339))
- **electrobun-service**: pass positional arguments to string scripts in execute() (PR [#1192](https://github.com/webdriverio/desktop-mobile/pull/1192))

## [@wdio/electron-service@11.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v11.0.0...wdio-electron-service@v11.1.0)

### Added

- **electron**: support path-string targets in isMockFunction (PR [#1211](https://github.com/webdriverio/desktop-mobile/pull/1211))

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- **electron,tauri,electrobun**: say browser mode captures no app logs (PR [#1337](https://github.com/webdriverio/desktop-mobile/pull/1337))
- **electron**: read only new mock calls on each sync (PR [#1270](https://github.com/webdriverio/desktop-mobile/pull/1270))
- **electron-service**: share startsWithFunctionKeyword from native-utils (PR [#1193](https://github.com/webdriverio/desktop-mobile/pull/1193))

### Fixed

- **electron**: keep mocks, execute and logs working after reloadSession() (PR [#1304](https://github.com/webdriverio/desktop-mobile/pull/1304))
- **electron**: sync instance mocks on multiremote element commands (PR [#1201](https://github.com/webdriverio/desktop-mobile/pull/1201))
- **electron**: apply W3C capabilities, zero CDP retry values and per-app AppArmor settings (PR [#1321](https://github.com/webdriverio/desktop-mobile/pull/1321))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **electron,dioxus,electrobun**: keep the encoding of deeplink URLs on macOS (PR [#1342](https://github.com/webdriverio/desktop-mobile/pull/1342))
- **native-spy,electron,electrobun,react-native**: read mock values the same way in every service (PR [#1306](https://github.com/webdriverio/desktop-mobile/pull/1306))
- **electron**: accept newer syntax in functions passed to execute() (PR [#1340](https://github.com/webdriverio/desktop-mobile/pull/1340))
- **electron,electrobun,react-native**: return NaN, Infinity, -0 and BigInt results from execute() (PR [#1325](https://github.com/webdriverio/desktop-mobile/pull/1325))
- keep standalone log files separate across concurrent sessions (PR [#1285](https://github.com/webdriverio/desktop-mobile/pull/1285))

## [@wdio/native-cdp-bridge@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v2.0.0...wdio-native-cdp-bridge@v2.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- cap unit test concurrency on macOS Intel (PR [#1311](https://github.com/webdriverio/desktop-mobile/pull/1311))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **electrobun**: keep each mock in the window it was created in (PR [#1331](https://github.com/webdriverio/desktop-mobile/pull/1331))
- **electrobun**: notice windows that open or close during a test (PR [#1329](https://github.com/webdriverio/desktop-mobile/pull/1329))
- **electron,electrobun,react-native**: return NaN, Infinity, -0 and BigInt results from execute() (PR [#1325](https://github.com/webdriverio/desktop-mobile/pull/1325))

## [@wdio/native-core@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v2.0.0...wdio-native-core@v2.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **native-core,tauri**: stop driver and CrabNebula backend on startup failure (PR [#1200](https://github.com/webdriverio/desktop-mobile/pull/1200))
- **electron,dioxus,electrobun**: keep the encoding of deeplink URLs on macOS (PR [#1342](https://github.com/webdriverio/desktop-mobile/pull/1342))
- keep standalone log files separate across concurrent sessions (PR [#1285](https://github.com/webdriverio/desktop-mobile/pull/1285))
- **native-core**: kill full process tree on Windows for all drivers (PR [#1202](https://github.com/webdriverio/desktop-mobile/pull/1202))

## [@wdio/native-mobile-core@2.0.0-next.3] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v2.0.0-next.2...wdio-native-mobile-core@v2.0.0-next.3)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **react-native,flutter**: throw a clear error in multiremote runs (PR [#1351](https://github.com/webdriverio/desktop-mobile/pull/1351))
- **react-native,flutter**: give each parallel worker a device that's free (PR [#1352](https://github.com/webdriverio/desktop-mobile/pull/1352))

## [@wdio/native-spy@2.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v2.0.0...wdio-native-spy@v2.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **native-spy,electron,electrobun,react-native**: read mock values the same way in every service (PR [#1306](https://github.com/webdriverio/desktop-mobile/pull/1306))

## [@wdio/native-types@3.1.0] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v3.0.0...wdio-native-types@v3.1.0)

### Added

- **electrobun**: add mock.withImplementation (PR [#1163](https://github.com/webdriverio/desktop-mobile/pull/1163))
- **electron**: support path-string targets in isMockFunction (PR [#1211](https://github.com/webdriverio/desktop-mobile/pull/1211))

### Changed

- split add-native-service into planning and building skills (PR [#1358](https://github.com/webdriverio/desktop-mobile/pull/1358))
- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))

### Fixed

- **tauri**: forward InvokeOptions to core.invoke for unmocked commands (PR [#1198](https://github.com/webdriverio/desktop-mobile/pull/1198) · closes [#1026](https://github.com/webdriverio/desktop-mobile/issues/1026))
- **tauri**: honor crabnebulaManageBackend: false in multiremote and statusPollTimeout on startup (PR [#1252](https://github.com/webdriverio/desktop-mobile/pull/1252))
- **dioxus**: use statusPollTimeout for the startup status requests (PR [#1322](https://github.com/webdriverio/desktop-mobile/pull/1322))
- **flutter**: drop the unsupported mock methods from the types (PR [#1313](https://github.com/webdriverio/desktop-mobile/pull/1313))
- **flutter**: reject withImplementation() instead of ignoring it in the app (PR [#1310](https://github.com/webdriverio/desktop-mobile/pull/1310))

## [@wdio/native-utils@3.0.1] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v3.0.0...wdio-native-utils@v3.0.1)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- **electron-service**: share startsWithFunctionKeyword from native-utils (PR [#1193](https://github.com/webdriverio/desktop-mobile/pull/1193))

### Fixed

- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))

## [@wdio/react-native-service@1.0.0-next.8] - 2027-01-01

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.7...wdio-react-native-service@v1.0.0-next.8)

### Changed

- update dependencies (PR [#1343](https://github.com/webdriverio/desktop-mobile/pull/1343))
- drop the per-package export specs (PR [#1177](https://github.com/webdriverio/desktop-mobile/pull/1177))

### Fixed

- **react-native,flutter**: throw a clear error in multiremote runs (PR [#1351](https://github.com/webdriverio/desktop-mobile/pull/1351))
- **react-native,flutter**: give each parallel worker a device that's free (PR [#1352](https://github.com/webdriverio/desktop-mobile/pull/1352))
- **electron,tauri,flutter**: reject function and symbol arguments in execute() (PR [#1346](https://github.com/webdriverio/desktop-mobile/pull/1346))
- **react-native**: pass positional arguments to string scripts in execute() (PR [#1302](https://github.com/webdriverio/desktop-mobile/pull/1302))
- **native-spy,electron,electrobun,react-native**: read mock values the same way in every service (PR [#1306](https://github.com/webdriverio/desktop-mobile/pull/1306))
- **electron,electrobun,react-native**: return NaN, Infinity, -0 and BigInt results from execute() (PR [#1325](https://github.com/webdriverio/desktop-mobile/pull/1325))

## Project-wide changes - 2027-01-01

### Changed

- close Android error dialogs that open late in E2E (PR [#1375](https://github.com/webdriverio/desktop-mobile/pull/1375))
- stop Android error dialogs from covering the app in E2E (PR [#1360](https://github.com/webdriverio/desktop-mobile/pull/1360))
- add a skill for auditing a service against the feature standard (PR [#1348](https://github.com/webdriverio/desktop-mobile/pull/1348))
- move the service feature standard into the architecture docs (PR [#1345](https://github.com/webdriverio/desktop-mobile/pull/1345))
- add a skill for extending a feature across the services (PR [#1316](https://github.com/webdriverio/desktop-mobile/pull/1316))
- check that the services have the same methods (PR [#1309](https://github.com/webdriverio/desktop-mobile/pull/1309))
- **tauri**: fail on Windows processes that outlive the E2E tests (PR [#1286](https://github.com/webdriverio/desktop-mobile/pull/1286))
- upgrade pnpm to v12.30.1 (PR [#1284](https://github.com/webdriverio/desktop-mobile/pull/1284))
- render GitHub release bodies from a release-notes template (PR [#1283](https://github.com/webdriverio/desktop-mobile/pull/1283))
- skip the GitHub release for `@wdio/dioxus-bridge` (PR [#1282](https://github.com/webdriverio/desktop-mobile/pull/1282))
- update releasekit.config.json
- run the standing-PR publish through the releasekit CLI (PR [#1280](https://github.com/webdriverio/desktop-mobile/pull/1280))
- turn on the standing PR's per-package channel toggles (PR [#1278](https://github.com/webdriverio/desktop-mobile/pull/1278))
- retry a failed standing-PR publish with the release:retry label (PR [#1275](https://github.com/webdriverio/desktop-mobile/pull/1275))
- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))

### Fixed

- **ci**: separate test caches by runner platform (PR [#1336](https://github.com/webdriverio/desktop-mobile/pull/1336))
- **scripts**: only group webdriverio monorepo packages in update-catalogs (PR [#1186](https://github.com/webdriverio/desktop-mobile/pull/1186))

### Dependencies & version bumps

- **deps**: bump cargo-bins/cargo-binstall in / (PR [#1362](https://github.com/webdriverio/desktop-mobile/pull/1362))
- **deps**: bump amannn/action-semantic-pull-request in / (PR [#1363](https://github.com/webdriverio/desktop-mobile/pull/1363))
- **deps**: bump dart-lang/setup-dart in / (PR [#1297](https://github.com/webdriverio/desktop-mobile/pull/1297))
- **deps**: bump github/codeql-action/init in / (PR [#1298](https://github.com/webdriverio/desktop-mobile/pull/1298))
- **deps**: bump github/codeql-action/analyze in / (PR [#1299](https://github.com/webdriverio/desktop-mobile/pull/1299))
- **deps**: bump github/codeql-action/upload-sarif in / (PR [#1300](https://github.com/webdriverio/desktop-mobile/pull/1300))
- **deps**: bump actions/setup-node in / (PR [#1220](https://github.com/webdriverio/desktop-mobile/pull/1220))
- **deps**: bump cargo-bins/cargo-binstall in / (PR [#1256](https://github.com/webdriverio/desktop-mobile/pull/1256))
- **deps**: bump github/codeql-action/analyze in / (PR [#1258](https://github.com/webdriverio/desktop-mobile/pull/1258))
- **deps**: bump github/codeql-action/init in /
- **deps**: bump github/codeql-action/upload-sarif in / (PR [#1259](https://github.com/webdriverio/desktop-mobile/pull/1259))

## [@wdio/electrobun-service@0.4.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.3.1...wdio-electrobun-service@v0.4.0)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **electrobun**: reset an existing mock when mock(target) is called again (PR [#1225](https://github.com/webdriverio/desktop-mobile/pull/1225) · closes [#1223](https://github.com/webdriverio/desktop-mobile/issues/1223))
- **electrobun**: gate the Linux console capture on captureFrontendLogs, and drop the options the service ignores (PR [#1167](https://github.com/webdriverio/desktop-mobile/pull/1167))
- **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **electrobun**: return a DOM element in a browser.electrobun.execute() result as an element reference (PR [#1048](https://github.com/webdriverio/desktop-mobile/pull/1048))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **electrobun**: resolve the CDP connection options and mode per multiremote instance (PR [#948](https://github.com/webdriverio/desktop-mobile/pull/948))
- **electrobun**: apply the clearMocks, resetMocks and restoreMocks options before each test (PR [#933](https://github.com/webdriverio/desktop-mobile/pull/933))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))
- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- **electrobun**: drop execute's cleanup guards for rare cases and the per-reference check (PR [#1061](https://github.com/webdriverio/desktop-mobile/pull/1061))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))

### Fixed

- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))
- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **electrobun**: keep Linux apps on X11, starting Xvfb only without an X display (PR [#795](https://github.com/webdriverio/desktop-mobile/pull/795))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## Project-wide changes - 2026-12-19

### Added

- **scripts**: sync crate-drift's tauri floors in update:tauri (PR [#1188](https://github.com/webdriverio/desktop-mobile/pull/1188))

### Changed

- skip the GitHub release for \@wdio/dioxus-bridge (PR [#1282](https://github.com/webdriverio/desktop-mobile/pull/1282))
- update releasekit.config.json
- run the standing-PR publish through the releasekit CLI (PR [#1280](https://github.com/webdriverio/desktop-mobile/pull/1280))
- turn on the standing PR's per-package channel toggles (PR [#1278](https://github.com/webdriverio/desktop-mobile/pull/1278))
- retry a failed standing-PR publish with the release:retry label (PR [#1275](https://github.com/webdriverio/desktop-mobile/pull/1275))
- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))
- fall back to 7-Zip when the Windows runner has no unzip (PR [#1227](https://github.com/webdriverio/desktop-mobile/pull/1227))
- **roadmap**: rewrite the roadmap for the current state (PR [#1159](https://github.com/webdriverio/desktop-mobile/pull/1159))
- pin setup-node in the package tests to a commit SHA (PR [#1157](https://github.com/webdriverio/desktop-mobile/pull/1157))
- pass cargo-binstall a tag now the action is pinned to a SHA (PR [#1152](https://github.com/webdriverio/desktop-mobile/pull/1152))
- pin every GitHub Action to a commit SHA (PR [#1136](https://github.com/webdriverio/desktop-mobile/pull/1136))
- build the bundler before its integration tests run (PR [#1140](https://github.com/webdriverio/desktop-mobile/pull/1140))
- drop minimumReleaseAgeExclude entries past pnpm's one-day cutoff (PR [#1134](https://github.com/webdriverio/desktop-mobile/pull/1134))
- upgrade releasekit packages to version 0.47.1 (PR [#1125](https://github.com/webdriverio/desktop-mobile/pull/1125))
- cleanup
- restore
- add ci helper
- add ci helper
- upgrade \@releasekit packages to version 0.44.0 (PR [#1083](https://github.com/webdriverio/desktop-mobile/pull/1083))
- format CHANGELOG.md (PR [#1073](https://github.com/webdriverio/desktop-mobile/pull/1073))
- cargo update every Dependabot lock in update:dependencies (PR [#1067](https://github.com/webdriverio/desktop-mobile/pull/1067))
- add update:actions and update:all (PR [#1068](https://github.com/webdriverio/desktop-mobile/pull/1068))
- run the Electron package tests on Linux and Windows ARM64 (PR [#1038](https://github.com/webdriverio/desktop-mobile/pull/1038))
- check the packages and run the package tests on WebdriverIO v9 (PR [#1011](https://github.com/webdriverio/desktop-mobile/pull/1011))
- log the Tauri Windows CrabNebula late-plugin flake as F15 (PR [#1036](https://github.com/webdriverio/desktop-mobile/pull/1036))
- log the Tauri Windows window-size flake and today's F13 runs (PR [#961](https://github.com/webdriverio/desktop-mobile/pull/961))
- run no pipelines for comment-only workflow changes (PR [#848](https://github.com/webdriverio/desktop-mobile/pull/848))
- classify pnpm-lock.yaml by the entries that changed (PR [#824](https://github.com/webdriverio/desktop-mobile/pull/824) · closes [#810](https://github.com/webdriverio/desktop-mobile/issues/810))
- log the Windows multiremote shared-profile flake (PR [#843](https://github.com/webdriverio/desktop-mobile/pull/843))
- drop jammy apt sources from the Linux Tauri and Dioxus jobs (PR [#821](https://github.com/webdriverio/desktop-mobile/pull/821))
- stop piping into grep -q under pipefail (PR [#822](https://github.com/webdriverio/desktop-mobile/pull/822))
- update the standing PR on label changes, and keep release workflows out of the CI matrix (PR [#786](https://github.com/webdriverio/desktop-mobile/pull/786))
- run lint only for release commits, and check Cargo lockfiles (PR [#778](https://github.com/webdriverio/desktop-mobile/pull/778))
- gate detect-changes, build and the mobile setup smoke test in CI Summary (PR [#782](https://github.com/webdriverio/desktop-mobile/pull/782))
- **release**: take the release notes model from the OLLAMA_MODEL variable (PR [#780](https://github.com/webdriverio/desktop-mobile/pull/780))

### Fixed

- rename ReleaseKit stable label key to graduate (PR [#1065](https://github.com/webdriverio/desktop-mobile/pull/1065))
- **ci**: fetch CI Summary by name when publishing a fork PR's Required status (PR [#882](https://github.com/webdriverio/desktop-mobile/pull/882))
- **ci**: give the Dioxus bridge build its real turbo inputs and outputs (PR [#788](https://github.com/webdriverio/desktop-mobile/pull/788))
- **ci**: install package-test tarballs without the shell, and drop update-packages.ts (PR [#779](https://github.com/webdriverio/desktop-mobile/pull/779))

### Dependencies & version bumps

- **deps-dev**: bump \@biomejs/biome from 2.6.2 to 2.6.3 in the development-dependencies group across 1 directory (PR [#819](https://github.com/webdriverio/desktop-mobile/pull/819))

## [@wdio/dioxus-bridge@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v1.1.0...wdio-dioxus-bridge@v2.0.0)

### Breaking

- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))
- **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (PR [#965](https://github.com/webdriverio/desktop-mobile/pull/965))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))
- **dioxus**: remove the bridge's with-bridge feature (PR [#719](https://github.com/webdriverio/desktop-mobile/pull/719))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **tauri,dioxus**: install the element helpers once per page, not in every script (PR [#977](https://github.com/webdriverio/desktop-mobile/pull/977) · closes [#972](https://github.com/webdriverio/desktop-mobile/issues/972))
- **dioxus-bridge**: rebuild the committed guest-js bundle (PR [#861](https://github.com/webdriverio/desktop-mobile/pull/861))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- check Rust formatting with rustfmt (PR [#727](https://github.com/webdriverio/desktop-mobile/pull/727))

### Fixed

- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/dioxus-service@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v1.1.0...wdio-dioxus-service@v2.0.0)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **dioxus**: align global options, browser-mode errors and standalone logDir with Tauri (PR [#1251](https://github.com/webdriverio/desktop-mobile/pull/1251) · closes [#1231](https://github.com/webdriverio/desktop-mobile/issues/1231))
- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **tauri,dioxus**: make create*Capabilities take full service options (PR [#1203](https://github.com/webdriverio/desktop-mobile/pull/1203) · closes [#1164](https://github.com/webdriverio/desktop-mobile/issues/1164))
- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (PR [#1041](https://github.com/webdriverio/desktop-mobile/pull/1041) · closes [#1014](https://github.com/webdriverio/desktop-mobile/issues/1014))
- **dioxus**: throw from triggerDeeplink() in browser mode (PR [#1058](https://github.com/webdriverio/desktop-mobile/pull/1058) · closes [#1057](https://github.com/webdriverio/desktop-mobile/issues/1057))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (PR [#965](https://github.com/webdriverio/desktop-mobile/pull/965))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **dioxus**: resolve driverProvider for each capability (PR [#949](https://github.com/webdriverio/desktop-mobile/pull/949))
- **dioxus,native-types**: pass 'dioxus:options'.args to the app and drop webviewOptions (PR [#946](https://github.com/webdriverio/desktop-mobile/pull/946) · closes [#938](https://github.com/webdriverio/desktop-mobile/issues/938))
- **dioxus**: give each multiremote instance its own mocks (PR [#921](https://github.com/webdriverio/desktop-mobile/pull/921) · closes [#905](https://github.com/webdriverio/desktop-mobile/issues/905))
- **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **tauri,dioxus**: allocate embedded instance ports with get-port (PR [#807](https://github.com/webdriverio/desktop-mobile/pull/807))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))
- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))
- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))
- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- improve action updater to handle sha pinning (PR [#1158](https://github.com/webdriverio/desktop-mobile/pull/1158))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- make the v10 checks fail when the fix they cover is reverted (PR [#1000](https://github.com/webdriverio/desktop-mobile/pull/1000))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **dioxus**: correct appBinaryPath's precedence and tighten the appArgs note (PR [#959](https://github.com/webdriverio/desktop-mobile/pull/959))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- test Dioxus on Weston as well as Xvfb (PR [#840](https://github.com/webdriverio/desktop-mobile/pull/840))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **dioxus**: fold platform support into the quick start (PR [#834](https://github.com/webdriverio/desktop-mobile/pull/834))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))

### Fixed

- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))
- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- **dioxus**: return each instance's result from execute on the multiremote root (PR [#955](https://github.com/webdriverio/desktop-mobile/pull/955))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [wdio-dioxus-driver@1.1.1] - 2026-12-19

### Changed

- update dependencies across multiple packages (\#1142)
- update dependencies across multiple packages (\#982)
- check Rust formatting with rustfmt (\#727)

### Fixed

- CI follow-ups for the dependency update (\#829)

## [wdio-dioxus-embedded-driver@2.0.0] - 2026-12-19

### Breaking

- **dioxus**: throw from switchWindow() for another window with the embedded driver (\#1233)
- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (\#1104)
- **tauri,dioxus**: make Element Clear fire the events chromedriver does (\#1094)
- **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (\#1041, \#1014)
- **tauri,dioxus**: release held keys and pointer buttons in reverse press order (\#978)
- **tauri,dioxus**: return a DOM element in a script result as an element reference (\#1016)
- **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)
- **tauri,dioxus**: fire change once focus leaves a field key actions edited (\#964)
- **tauri,dioxus**: move focus on Tab in the embedded drivers, and press Tab for a tab character (\#924)
- **tauri,dioxus**: send and type the shifted character with Shift held in the embedded drivers (\#919, \#894)
- **dioxus**: press special keys in Element Send Keys instead of writing them into the element (\#922, \#912)
- **dioxus**: type, delete and break lines from key actions in the embedded driver (\#920, \#906)
- **tauri,dioxus**: click a focused button on Enter and Space in the embedded drivers (\#910)
- **tauri,dioxus**: submit an input's form on Enter in the embedded drivers (\#898)
- **dioxus**: send browser key codes, Shift, and newline and backspace as keys (\#897, \#888)
- **dioxus**: fail screenshots as unsupported instead of returning a blank image (\#891, \#739)
- **dioxus**: fire change when focus leaves, not during Clear and Send Keys (\#871)

### Changed

- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- forbid nested ternaries in Biome (\#1153)
- update dependencies across multiple packages (\#1142)
- **dioxus**: say an uncancelled submit doesn't navigate the page (\#1009)
- **dioxus,tauri**: check focus events in windows without OS focus (\#1004)
- update dependencies across multiple packages (\#982)
- **tauri,dioxus**: install the element helpers once per page, not in every script (\#977, \#972)
- **dioxus**: drop the claim that the external provider supports screenshots (\#960)
- check Rust formatting with rustfmt (\#727)

### Fixed

- **dioxus**: stop the screenshot error pointing at the external provider (\#1093)
- CI follow-ups for the dependency update (\#829)

## [wdio-dioxus@2.0.0] - 2026-12-19

### Breaking

- **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)

### Changed

- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- update dependencies across multiple packages (\#1142)
- check Rust formatting with rustfmt (\#727)

### Dependencies & version bumps

- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (\#818)

## Project-wide changes - 2026-12-19

### Added

- **scripts**: sync crate-drift's tauri floors in update:tauri (PR [#1188](https://github.com/webdriverio/desktop-mobile/pull/1188))

### Changed

- skip the GitHub release for \@wdio/dioxus-bridge (PR [#1282](https://github.com/webdriverio/desktop-mobile/pull/1282))
- update releasekit.config.json
- run the standing-PR publish through the releasekit CLI (PR [#1280](https://github.com/webdriverio/desktop-mobile/pull/1280))
- turn on the standing PR's per-package channel toggles (PR [#1278](https://github.com/webdriverio/desktop-mobile/pull/1278))
- retry a failed standing-PR publish with the release:retry label (PR [#1275](https://github.com/webdriverio/desktop-mobile/pull/1275))
- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))
- fall back to 7-Zip when the Windows runner has no unzip (PR [#1227](https://github.com/webdriverio/desktop-mobile/pull/1227))
- **roadmap**: rewrite the roadmap for the current state (PR [#1159](https://github.com/webdriverio/desktop-mobile/pull/1159))
- pin setup-node in the package tests to a commit SHA (PR [#1157](https://github.com/webdriverio/desktop-mobile/pull/1157))
- pass cargo-binstall a tag now the action is pinned to a SHA (PR [#1152](https://github.com/webdriverio/desktop-mobile/pull/1152))
- pin every GitHub Action to a commit SHA (PR [#1136](https://github.com/webdriverio/desktop-mobile/pull/1136))
- build the bundler before its integration tests run (PR [#1140](https://github.com/webdriverio/desktop-mobile/pull/1140))
- drop minimumReleaseAgeExclude entries past pnpm's one-day cutoff (PR [#1134](https://github.com/webdriverio/desktop-mobile/pull/1134))
- upgrade releasekit packages to version 0.47.1 (PR [#1125](https://github.com/webdriverio/desktop-mobile/pull/1125))
- cleanup
- restore
- add ci helper
- add ci helper
- upgrade \@releasekit packages to version 0.44.0 (PR [#1083](https://github.com/webdriverio/desktop-mobile/pull/1083))
- format CHANGELOG.md (PR [#1073](https://github.com/webdriverio/desktop-mobile/pull/1073))
- cargo update every Dependabot lock in update:dependencies (PR [#1067](https://github.com/webdriverio/desktop-mobile/pull/1067))
- add update:actions and update:all (PR [#1068](https://github.com/webdriverio/desktop-mobile/pull/1068))
- run the Electron package tests on Linux and Windows ARM64 (PR [#1038](https://github.com/webdriverio/desktop-mobile/pull/1038))
- check the packages and run the package tests on WebdriverIO v9 (PR [#1011](https://github.com/webdriverio/desktop-mobile/pull/1011))
- log the Tauri Windows CrabNebula late-plugin flake as F15 (PR [#1036](https://github.com/webdriverio/desktop-mobile/pull/1036))
- log the Tauri Windows window-size flake and today's F13 runs (PR [#961](https://github.com/webdriverio/desktop-mobile/pull/961))
- run no pipelines for comment-only workflow changes (PR [#848](https://github.com/webdriverio/desktop-mobile/pull/848))
- classify pnpm-lock.yaml by the entries that changed (PR [#824](https://github.com/webdriverio/desktop-mobile/pull/824) · closes [#810](https://github.com/webdriverio/desktop-mobile/issues/810))
- log the Windows multiremote shared-profile flake (PR [#843](https://github.com/webdriverio/desktop-mobile/pull/843))
- drop jammy apt sources from the Linux Tauri and Dioxus jobs (PR [#821](https://github.com/webdriverio/desktop-mobile/pull/821))
- stop piping into grep -q under pipefail (PR [#822](https://github.com/webdriverio/desktop-mobile/pull/822))

### Fixed

- rename ReleaseKit stable label key to graduate (PR [#1065](https://github.com/webdriverio/desktop-mobile/pull/1065))
- **ci**: fetch CI Summary by name when publishing a fork PR's Required status (PR [#882](https://github.com/webdriverio/desktop-mobile/pull/882))
- **ci**: give the Dioxus bridge build its real turbo inputs and outputs (PR [#788](https://github.com/webdriverio/desktop-mobile/pull/788))

### Dependencies & version bumps

- **deps-dev**: bump \@biomejs/biome from 2.6.2 to 2.6.3 in the development-dependencies group across 1 directory (PR [#819](https://github.com/webdriverio/desktop-mobile/pull/819))

## [@wdio/tauri-plugin@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v1.5.1...wdio-tauri-plugin@v2.0.0)

### Breaking

- **tauri**: let mocks see the commands the app invokes in native mode (PR [#1017](https://github.com/webdriverio/desktop-mobile/pull/1017) · closes [#887](https://github.com/webdriverio/desktop-mobile/issues/887))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **tauri**: emit triggerDeeplink's event on the app's main thread (PR [#857](https://github.com/webdriverio/desktop-mobile/pull/857))
- **tauri**: one tested tauri floor, ^2.10 (PR [#799](https://github.com/webdriverio/desktop-mobile/pull/799))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- **tauri**: check that triggerDeeplink emits on the app's main thread (PR [#1088](https://github.com/webdriverio/desktop-mobile/pull/1088))
- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- check Rust formatting with rustfmt (PR [#727](https://github.com/webdriverio/desktop-mobile/pull/727))

### Fixed

- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- **tauri**: declare the Rust versions the plugins need (PR [#1002](https://github.com/webdriverio/desktop-mobile/pull/1002))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

### Dependencies & version bumps

- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (PR [#818](https://github.com/webdriverio/desktop-mobile/pull/818))

## [@wdio/tauri-service@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v1.5.1...wdio-tauri-service@v2.0.0)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **tauri**: point browser.tauri.execute() at the session's window (PR [#1239](https://github.com/webdriverio/desktop-mobile/pull/1239) · closes [#1056](https://github.com/webdriverio/desktop-mobile/issues/1056))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **tauri,dioxus**: make create*Capabilities take full service options (PR [#1203](https://github.com/webdriverio/desktop-mobile/pull/1203) · closes [#1164](https://github.com/webdriverio/desktop-mobile/issues/1164))
- **electron,tauri**: drop browser re-export from \@wdio/globals (PR [#1169](https://github.com/webdriverio/desktop-mobile/pull/1169))
- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (PR [#1104](https://github.com/webdriverio/desktop-mobile/pull/1104))
- **tauri**: return a DOM element in an external-provider browser.tauri.execute() result as an element reference (PR [#1049](https://github.com/webdriverio/desktop-mobile/pull/1049))
- **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (PR [#1041](https://github.com/webdriverio/desktop-mobile/pull/1041) · closes [#1014](https://github.com/webdriverio/desktop-mobile/issues/1014))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **tauri**: return a DOM element in a browser.tauri.execute() result as an element reference (PR [#1042](https://github.com/webdriverio/desktop-mobile/pull/1042) · closes [#1028](https://github.com/webdriverio/desktop-mobile/issues/1028), [#1028](https://github.com/webdriverio/desktop-mobile/issues/1028))
- **tauri**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1010](https://github.com/webdriverio/desktop-mobile/pull/1010))
- **tauri**: record a browser-mode mock's args alone, without a trailing null (PR [#1022](https://github.com/webdriverio/desktop-mobile/pull/1022))
- **tauri**: let mocks see the commands the app invokes in native mode (PR [#1017](https://github.com/webdriverio/desktop-mobile/pull/1017) · closes [#887](https://github.com/webdriverio/desktop-mobile/issues/887))
- **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **tauri,native-types**: type tauri:options.webviewOptions as msedgedriver's WebView2 options (PR [#958](https://github.com/webdriverio/desktop-mobile/pull/958))
- **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **tauri**: give each multiremote instance its own windowLabel and reject mixed driver providers (PR [#950](https://github.com/webdriverio/desktop-mobile/pull/950))
- **tauri**: apply each multiremote instance's own mock options to its mocks (PR [#930](https://github.com/webdriverio/desktop-mobile/pull/930))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **tauri**: give each multiremote instance its own mocks (PR [#899](https://github.com/webdriverio/desktop-mobile/pull/899) · closes [#849](https://github.com/webdriverio/desktop-mobile/issues/849))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **tauri**: emit triggerDeeplink's event on the app's main thread (PR [#857](https://github.com/webdriverio/desktop-mobile/pull/857))
- **tauri**: deliver triggerDeeplink to the app's deep-link handler (PR [#826](https://github.com/webdriverio/desktop-mobile/pull/826) · closes [#805](https://github.com/webdriverio/desktop-mobile/issues/805))
- **native-types,tauri**: remove the unused commandTimeout option (PR [#832](https://github.com/webdriverio/desktop-mobile/pull/832))
- **tauri,dioxus**: allocate embedded instance ports with get-port (PR [#807](https://github.com/webdriverio/desktop-mobile/pull/807))
- **tauri**: one tested tauri floor, ^2.10 (PR [#799](https://github.com/webdriverio/desktop-mobile/pull/799))
- **tauri**: pick the triggerDeeplink path from the worker's provider (PR [#804](https://github.com/webdriverio/desktop-mobile/pull/804) · closes [#701](https://github.com/webdriverio/desktop-mobile/issues/701))
- **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (PR [#802](https://github.com/webdriverio/desktop-mobile/pull/802))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))
- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))
- **tauri,native-spy**: read every mock's call data in one eval per window (PR [#1108](https://github.com/webdriverio/desktop-mobile/pull/1108))
- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))
- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **tauri**: drop review guards and tests for unlikely cases (PR [#1037](https://github.com/webdriverio/desktop-mobile/pull/1037))
- **tauri**: send async scripts through the embedded driver's execute_async_script (PR [#1008](https://github.com/webdriverio/desktop-mobile/pull/1008))
- **tauri,dioxus**: install the element helpers once per page, not in every script (PR [#977](https://github.com/webdriverio/desktop-mobile/pull/977) · closes [#972](https://github.com/webdriverio/desktop-mobile/issues/972))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **tauri**: stub describeDisplay in the launcher integration tests (PR [#895](https://github.com/webdriverio/desktop-mobile/pull/895))
- **tauri**: test Tauri on Weston as well as Xvfb (PR [#879](https://github.com/webdriverio/desktop-mobile/pull/879))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **tauri**: fold platform support into the quick start (PR [#837](https://github.com/webdriverio/desktop-mobile/pull/837))
- format the CI flake log and Tauri configuration page (PR [#854](https://github.com/webdriverio/desktop-mobile/pull/854))
- **tauri**: clarify startTimeout and logLevel (PR [#839](https://github.com/webdriverio/desktop-mobile/pull/839))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **tauri**: drop the redundant triggerDeeplink provider fallback (PR [#811](https://github.com/webdriverio/desktop-mobile/pull/811))

### Fixed

- **tauri**: start the session in the window the label names (PR [#1264](https://github.com/webdriverio/desktop-mobile/pull/1264) · closes [#1248](https://github.com/webdriverio/desktop-mobile/issues/1248))
- **tauri**: run a Linux async script in the selected frame (PR [#1240](https://github.com/webdriverio/desktop-mobile/pull/1240) · closes [#1025](https://github.com/webdriverio/desktop-mobile/issues/1025))
- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- **tauri**: update mocks one at a time, whatever platform the test runner is on (PR [#1096](https://github.com/webdriverio/desktop-mobile/pull/1096))
- **tauri**: read the version current msedgedriver prints (PR [#1123](https://github.com/webdriverio/desktop-mobile/pull/1123))
- **tauri**: extract the downloaded msedgedriver without Expand-Archive (PR [#1130](https://github.com/webdriverio/desktop-mobile/pull/1130))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- **tauri,native-utils**: report a Wayland display in the launcher logs and say which variable is set (PR [#890](https://github.com/webdriverio/desktop-mobile/pull/890))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- **tauri**: honour logLevel for tauri-driver output (PR [#825](https://github.com/webdriverio/desktop-mobile/pull/825))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **tauri**: treat an unset driverProvider as embedded in the worker (PR [#806](https://github.com/webdriverio/desktop-mobile/pull/806))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [tauri-plugin-wdio-webdriver@2.0.0] - 2026-12-19

### Breaking

- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (\#1104)
- **tauri,dioxus**: make Element Clear fire the events chromedriver does (\#1094)
- **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (\#1041, \#1014)
- **tauri**: return a DOM element in a browser.tauri.execute() result as an element reference (\#1042, \#1028, \#1028)
- **tauri,dioxus**: release held keys and pointer buttons in reverse press order (\#978)
- **tauri,dioxus**: return a DOM element in a script result as an element reference (\#1016)
- **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)
- **tauri,dioxus**: fire change once focus leaves a field key actions edited (\#964)
- **tauri,dioxus**: move focus on Tab in the embedded drivers, and press Tab for a tab character (\#924)
- **tauri,dioxus**: send and type the shifted character with Shift held in the embedded drivers (\#919, \#894)
- **tauri,dioxus**: click a focused button on Enter and Space in the embedded drivers (\#910)
- **tauri,dioxus**: submit an input's form on Enter in the embedded drivers (\#898)
- **tauri**: send browser key codes for printable keys (\#828, \#756)
- **dioxus**: fire change when focus leaves, not during Clear and Send Keys (\#871)
- **tauri**: fire change when focus leaves a field or Enter commits it, not during Send Keys (\#827, \#738)
- **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (\#802)

### Added

- **tauri**: run a direct eval with a session in that session's window (\#1265)

### Changed

- **tauri-plugin-webdriver**: update rust-version from 1.83 to 1.92 in Cargo.toml (\#1191)
- update dependencies across multiple packages to latest versions (\#1187)
- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- forbid nested ternaries in Biome (\#1153)
- update dependencies across multiple packages (\#1142)
- **dioxus,tauri**: check focus events in windows without OS focus (\#1004)
- update dependencies across multiple packages (\#982)
- **tauri,dioxus**: install the element helpers once per page, not in every script (\#977, \#972)
- **tauri**: disable unused objc2 default features (\#865)
- **tauri**: fold platform support into the quick start (\#837)
- check Rust formatting with rustfmt (\#727)

### Fixed

- **tauri**: run a Linux async script in the selected frame (\#1240, \#1025)
- **tauri**: report script exceptions on Windows instead of returning null (\#1097)
- **tauri**: keep concurrent Find Elements requests from returning each other's elements (\#1102)
- **tauri**: declare the Rust versions the plugins need (\#1002)
- **tauri**: report a script timeout when a Linux async script never calls done (\#1035)
- CI follow-ups for the dependency update (\#829)
- **tauri**: run macOS async scripts through the polling sync path (\#796)

### Dependencies & version bumps

- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (\#818)

## Project-wide changes - 2026-12-19

### Added

- **scripts**: sync crate-drift's tauri floors in update:tauri (PR [#1188](https://github.com/webdriverio/desktop-mobile/pull/1188))

### Changed

- update releasekit.config.json
- run the standing-PR publish through the releasekit CLI (PR [#1280](https://github.com/webdriverio/desktop-mobile/pull/1280))
- turn on the standing PR's per-package channel toggles (PR [#1278](https://github.com/webdriverio/desktop-mobile/pull/1278))
- retry a failed standing-PR publish with the release:retry label (PR [#1275](https://github.com/webdriverio/desktop-mobile/pull/1275))
- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))
- fall back to 7-Zip when the Windows runner has no unzip (PR [#1227](https://github.com/webdriverio/desktop-mobile/pull/1227))
- **roadmap**: rewrite the roadmap for the current state (PR [#1159](https://github.com/webdriverio/desktop-mobile/pull/1159))
- pin setup-node in the package tests to a commit SHA (PR [#1157](https://github.com/webdriverio/desktop-mobile/pull/1157))
- pass cargo-binstall a tag now the action is pinned to a SHA (PR [#1152](https://github.com/webdriverio/desktop-mobile/pull/1152))
- pin every GitHub Action to a commit SHA (PR [#1136](https://github.com/webdriverio/desktop-mobile/pull/1136))
- build the bundler before its integration tests run (PR [#1140](https://github.com/webdriverio/desktop-mobile/pull/1140))
- drop minimumReleaseAgeExclude entries past pnpm's one-day cutoff (PR [#1134](https://github.com/webdriverio/desktop-mobile/pull/1134))
- upgrade releasekit packages to version 0.47.1 (PR [#1125](https://github.com/webdriverio/desktop-mobile/pull/1125))
- cleanup
- restore
- add ci helper
- add ci helper
- upgrade \@releasekit packages to version 0.44.0 (PR [#1083](https://github.com/webdriverio/desktop-mobile/pull/1083))
- format CHANGELOG.md (PR [#1073](https://github.com/webdriverio/desktop-mobile/pull/1073))
- cargo update every Dependabot lock in update:dependencies (PR [#1067](https://github.com/webdriverio/desktop-mobile/pull/1067))
- add update:actions and update:all (PR [#1068](https://github.com/webdriverio/desktop-mobile/pull/1068))
- run the Electron package tests on Linux and Windows ARM64 (PR [#1038](https://github.com/webdriverio/desktop-mobile/pull/1038))
- check the packages and run the package tests on WebdriverIO v9 (PR [#1011](https://github.com/webdriverio/desktop-mobile/pull/1011))
- log the Tauri Windows CrabNebula late-plugin flake as F15 (PR [#1036](https://github.com/webdriverio/desktop-mobile/pull/1036))
- log the Tauri Windows window-size flake and today's F13 runs (PR [#961](https://github.com/webdriverio/desktop-mobile/pull/961))
- run no pipelines for comment-only workflow changes (PR [#848](https://github.com/webdriverio/desktop-mobile/pull/848))
- classify pnpm-lock.yaml by the entries that changed (PR [#824](https://github.com/webdriverio/desktop-mobile/pull/824) · closes [#810](https://github.com/webdriverio/desktop-mobile/issues/810))
- log the Windows multiremote shared-profile flake (PR [#843](https://github.com/webdriverio/desktop-mobile/pull/843))
- drop jammy apt sources from the Linux Tauri and Dioxus jobs (PR [#821](https://github.com/webdriverio/desktop-mobile/pull/821))
- stop piping into grep -q under pipefail (PR [#822](https://github.com/webdriverio/desktop-mobile/pull/822))
- update the standing PR on label changes, and keep release workflows out of the CI matrix (PR [#786](https://github.com/webdriverio/desktop-mobile/pull/786))
- run lint only for release commits, and check Cargo lockfiles (PR [#778](https://github.com/webdriverio/desktop-mobile/pull/778))
- gate detect-changes, build and the mobile setup smoke test in CI Summary (PR [#782](https://github.com/webdriverio/desktop-mobile/pull/782))
- **release**: take the release notes model from the OLLAMA_MODEL variable (PR [#780](https://github.com/webdriverio/desktop-mobile/pull/780))

### Fixed

- rename ReleaseKit stable label key to graduate (PR [#1065](https://github.com/webdriverio/desktop-mobile/pull/1065))
- **ci**: fetch CI Summary by name when publishing a fork PR's Required status (PR [#882](https://github.com/webdriverio/desktop-mobile/pull/882))
- **ci**: give the Dioxus bridge build its real turbo inputs and outputs (PR [#788](https://github.com/webdriverio/desktop-mobile/pull/788))
- **ci**: install package-test tarballs without the shell, and drop update-packages.ts (PR [#779](https://github.com/webdriverio/desktop-mobile/pull/779))

### Dependencies & version bumps

- **deps-dev**: bump \@biomejs/biome from 2.6.2 to 2.6.3 in the development-dependencies group across 1 directory (PR [#819](https://github.com/webdriverio/desktop-mobile/pull/819))

## [@wdio/electron-service@11.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v10.4.1...wdio-electron-service@v11.0.0)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **electron,native-types**: keep the mock-update scheduler's hooks off the public mock type (PR [#1234](https://github.com/webdriverio/desktop-mobile/pull/1234))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))
- **electron**: rename ElectronStandaloneCapability to ElectronCapabilities (PR [#1230](https://github.com/webdriverio/desktop-mobile/pull/1230))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **electron**: match the bulk mock methods' target by whole name or * wildcard (PR [#1183](https://github.com/webdriverio/desktop-mobile/pull/1183))
- **electron**: remove native mocks on mockRestore() (PR [#1214](https://github.com/webdriverio/desktop-mobile/pull/1214) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- **electron**: unregister browser-mode channels on mockRestore() (PR [#1208](https://github.com/webdriverio/desktop-mobile/pull/1208) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- **electron**: preserve repeated arguments when combining chromeOptions and appArgs (PR [#1160](https://github.com/webdriverio/desktop-mobile/pull/1160) · closes [#957](https://github.com/webdriverio/desktop-mobile/issues/957))
- **electron,tauri**: drop browser re-export from \@wdio/globals (PR [#1169](https://github.com/webdriverio/desktop-mobile/pull/1169))
- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- **electron**: copy API mocks' results from the app instead of rerunning their implementation (PR [#1141](https://github.com/webdriverio/desktop-mobile/pull/1141))
- **electron**: make every class constructor mock operation reach the app (PR [#1132](https://github.com/webdriverio/desktop-mobile/pull/1132) · closes [#1131](https://github.com/webdriverio/desktop-mobile/issues/1131))
- **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **electron,native-types**: find electron-builder apps built for Windows ARM64 or ia32, and prefer the host arch (PR [#1039](https://github.com/webdriverio/desktop-mobile/pull/1039))
- **electron**: reset an existing mock when browser-mode mock(channel) is called again (PR [#1024](https://github.com/webdriverio/desktop-mobile/pull/1024) · closes [#1023](https://github.com/webdriverio/desktop-mobile/issues/1023))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **electron**: apply each multiremote instance's own mode, log capture and deeplink options (PR [#952](https://github.com/webdriverio/desktop-mobile/pull/952))
- **electron**: give each multiremote instance its own mocks (PR [#923](https://github.com/webdriverio/desktop-mobile/pull/923))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Added

- **electron**: export the service's option and capability types (PR [#1178](https://github.com/webdriverio/desktop-mobile/pull/1178))
- **electron**: warn when the only app build found can't run on this machine (PR [#1045](https://github.com/webdriverio/desktop-mobile/pull/1045))
- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))
- **electron**: add [#1183](https://github.com/webdriverio/desktop-mobile/issues/1183) to the release notes (PR [#1232](https://github.com/webdriverio/desktop-mobile/pull/1232))
- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))
- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- **electron**: check that a class mock is created and stored in its own instance (PR [#1086](https://github.com/webdriverio/desktop-mobile/pull/1086))
- make the v10 checks fail when the fix they cover is reverted (PR [#1000](https://github.com/webdriverio/desktop-mobile/pull/1000))
- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update WebdriverIO and related dependencies to version 10.2.0 (PR [#1059](https://github.com/webdriverio/desktop-mobile/pull/1059))
- **electron**: run the unit tests in Node, which none of them needs jsdom for (PR [#1062](https://github.com/webdriverio/desktop-mobile/pull/1062))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- pin the next catalog's WebdriverIO packages to their upcoming release (PR [#1031](https://github.com/webdriverio/desktop-mobile/pull/1031))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **electron**: test Electron on Weston as well as Xvfb (PR [#876](https://github.com/webdriverio/desktop-mobile/pull/876))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))

### Fixed

- **electron**: return the existing mock when mocking a class again (PR [#1236](https://github.com/webdriverio/desktop-mobile/pull/1236) · closes [#1216](https://github.com/webdriverio/desktop-mobile/issues/1216))
- **electron**: ignore repeat mockRestore() calls in browser mode (PR [#1215](https://github.com/webdriverio/desktop-mobile/pull/1215))
- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **electron,native-cdp-bridge**: report the CDP bridge connection error (PR [#814](https://github.com/webdriverio/desktop-mobile/pull/814))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/native-cdp-bridge@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v1.3.1...wdio-native-cdp-bridge@v2.0.0)

### Breaking

- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))

### Fixed

- **native-cdp-bridge**: preserve wait-port rejection messages instead of reporting a port timeout (PR [#881](https://github.com/webdriverio/desktop-mobile/pull/881))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **electron,native-cdp-bridge**: report the CDP bridge connection error (PR [#814](https://github.com/webdriverio/desktop-mobile/pull/814))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/native-core@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v1.3.1...wdio-native-core@v2.0.0)

### Breaking

- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **native-core**: describe how DriverProcess starts and stops drivers on Windows (PR [#968](https://github.com/webdriverio/desktop-mobile/pull/968))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))

### Fixed

- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/native-spy@2.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v1.4.1...wdio-native-spy@v2.0.0)

### Breaking

- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))
- **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- **tauri**: record a browser-mode mock's args alone, without a trailing null (PR [#1022](https://github.com/webdriverio/desktop-mobile/pull/1022))
- **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Changed

- **tauri,native-spy**: read every mock's call data in one eval per window (PR [#1108](https://github.com/webdriverio/desktop-mobile/pull/1108))
- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))

### Fixed

- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/native-types@3.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v2.6.1...wdio-native-types@v3.0.0)

### Breaking

- **dioxus**: align global options, browser-mode errors and standalone logDir with Tauri (PR [#1251](https://github.com/webdriverio/desktop-mobile/pull/1251) · closes [#1231](https://github.com/webdriverio/desktop-mobile/issues/1231))
- **electron,native-types**: keep the mock-update scheduler's hooks off the public mock type (PR [#1234](https://github.com/webdriverio/desktop-mobile/pull/1234))
- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))
- **electron**: rename ElectronStandaloneCapability to ElectronCapabilities (PR [#1230](https://github.com/webdriverio/desktop-mobile/pull/1230))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **electron**: match the bulk mock methods' target by whole name or * wildcard (PR [#1183](https://github.com/webdriverio/desktop-mobile/pull/1183))
- **electrobun**: gate the Linux console capture on captureFrontendLogs, and drop the options the service ignores (PR [#1167](https://github.com/webdriverio/desktop-mobile/pull/1167))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **electron,native-types**: find electron-builder apps built for Windows ARM64 or ia32, and prefer the host arch (PR [#1039](https://github.com/webdriverio/desktop-mobile/pull/1039))
- **tauri**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1010](https://github.com/webdriverio/desktop-mobile/pull/1010))
- **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **tauri,native-types**: type tauri:options.webviewOptions as msedgedriver's WebView2 options (PR [#958](https://github.com/webdriverio/desktop-mobile/pull/958))
- **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **dioxus,native-types**: pass 'dioxus:options'.args to the app and drop webviewOptions (PR [#946](https://github.com/webdriverio/desktop-mobile/pull/946) · closes [#938](https://github.com/webdriverio/desktop-mobile/issues/938))
- **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **native-types,tauri**: remove the unused commandTimeout option (PR [#832](https://github.com/webdriverio/desktop-mobile/pull/832))
- **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (PR [#802](https://github.com/webdriverio/desktop-mobile/pull/802))
- **native-types,electron**: remove the deprecated mock overloads (PR [#801](https://github.com/webdriverio/desktop-mobile/pull/801))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **native-types**: document Tauri's mock.withImplementation (PR [#914](https://github.com/webdriverio/desktop-mobile/pull/914))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))

### Fixed

- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))

## [@wdio/native-utils@3.0.0] - 2026-12-19

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v2.8.1...wdio-native-utils@v3.0.0)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))

### Fixed

- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))
- **tauri,native-utils**: report a Wayland display in the launcher logs and say which variable is set (PR [#890](https://github.com/webdriverio/desktop-mobile/pull/890))
- **native-utils**: count a Wayland display in the display diagnostic (PR [#878](https://github.com/webdriverio/desktop-mobile/pull/878))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## Project-wide changes - 2026-12-19

### Added

- **scripts**: sync crate-drift's tauri floors in update:tauri (PR [#1188](https://github.com/webdriverio/desktop-mobile/pull/1188))

### Changed

- turn on the standing PR's per-package channel toggles (PR [#1278](https://github.com/webdriverio/desktop-mobile/pull/1278))
- retry a failed standing-PR publish with the release:retry label (PR [#1275](https://github.com/webdriverio/desktop-mobile/pull/1275))
- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))
- fall back to 7-Zip when the Windows runner has no unzip (PR [#1227](https://github.com/webdriverio/desktop-mobile/pull/1227))
- **roadmap**: rewrite the roadmap for the current state (PR [#1159](https://github.com/webdriverio/desktop-mobile/pull/1159))
- pin setup-node in the package tests to a commit SHA (PR [#1157](https://github.com/webdriverio/desktop-mobile/pull/1157))
- pass cargo-binstall a tag now the action is pinned to a SHA (PR [#1152](https://github.com/webdriverio/desktop-mobile/pull/1152))
- pin every GitHub Action to a commit SHA (PR [#1136](https://github.com/webdriverio/desktop-mobile/pull/1136))
- build the bundler before its integration tests run (PR [#1140](https://github.com/webdriverio/desktop-mobile/pull/1140))
- drop minimumReleaseAgeExclude entries past pnpm's one-day cutoff (PR [#1134](https://github.com/webdriverio/desktop-mobile/pull/1134))
- upgrade releasekit packages to version 0.47.1 (PR [#1125](https://github.com/webdriverio/desktop-mobile/pull/1125))
- cleanup
- restore
- add ci helper
- add ci helper
- upgrade \@releasekit packages to version 0.44.0 (PR [#1083](https://github.com/webdriverio/desktop-mobile/pull/1083))
- format CHANGELOG.md (PR [#1073](https://github.com/webdriverio/desktop-mobile/pull/1073))
- cargo update every Dependabot lock in update:dependencies (PR [#1067](https://github.com/webdriverio/desktop-mobile/pull/1067))
- add update:actions and update:all (PR [#1068](https://github.com/webdriverio/desktop-mobile/pull/1068))
- run the Electron package tests on Linux and Windows ARM64 (PR [#1038](https://github.com/webdriverio/desktop-mobile/pull/1038))
- check the packages and run the package tests on WebdriverIO v9 (PR [#1011](https://github.com/webdriverio/desktop-mobile/pull/1011))
- log the Tauri Windows CrabNebula late-plugin flake as F15 (PR [#1036](https://github.com/webdriverio/desktop-mobile/pull/1036))
- log the Tauri Windows window-size flake and today's F13 runs (PR [#961](https://github.com/webdriverio/desktop-mobile/pull/961))
- run no pipelines for comment-only workflow changes (PR [#848](https://github.com/webdriverio/desktop-mobile/pull/848))
- classify pnpm-lock.yaml by the entries that changed (PR [#824](https://github.com/webdriverio/desktop-mobile/pull/824) · closes [#810](https://github.com/webdriverio/desktop-mobile/issues/810))
- log the Windows multiremote shared-profile flake (PR [#843](https://github.com/webdriverio/desktop-mobile/pull/843))
- drop jammy apt sources from the Linux Tauri and Dioxus jobs (PR [#821](https://github.com/webdriverio/desktop-mobile/pull/821))
- stop piping into grep -q under pipefail (PR [#822](https://github.com/webdriverio/desktop-mobile/pull/822))
- update the standing PR on label changes, and keep release workflows out of the CI matrix (PR [#786](https://github.com/webdriverio/desktop-mobile/pull/786))
- run lint only for release commits, and check Cargo lockfiles (PR [#778](https://github.com/webdriverio/desktop-mobile/pull/778))
- gate detect-changes, build and the mobile setup smoke test in CI Summary (PR [#782](https://github.com/webdriverio/desktop-mobile/pull/782))
- **release**: take the release notes model from the OLLAMA_MODEL variable (PR [#780](https://github.com/webdriverio/desktop-mobile/pull/780))

### Fixed

- rename ReleaseKit stable label key to graduate (PR [#1065](https://github.com/webdriverio/desktop-mobile/pull/1065))
- **ci**: fetch CI Summary by name when publishing a fork PR's Required status (PR [#882](https://github.com/webdriverio/desktop-mobile/pull/882))
- **ci**: give the Dioxus bridge build its real turbo inputs and outputs (PR [#788](https://github.com/webdriverio/desktop-mobile/pull/788))
- **ci**: install package-test tarballs without the shell, and drop update-packages.ts (PR [#779](https://github.com/webdriverio/desktop-mobile/pull/779))

### Dependencies & version bumps

- **deps-dev**: bump \@biomejs/biome from 2.6.2 to 2.6.3 in the development-dependencies group across 1 directory (PR [#819](https://github.com/webdriverio/desktop-mobile/pull/819))

## [@wdio/dioxus-service@2.0.0-next.5] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0-next.4...wdio-dioxus-service@v2.0.0-next.5)

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))

## [@wdio/tauri-service@2.0.0-next.5] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0-next.4...wdio-tauri-service@v2.0.0-next.5)

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))

## [@wdio/electrobun-service@0.4.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.4.0-next.2...wdio-electrobun-service@v0.4.0-next.3)

### Changed

- reword how a repeated mock() call resets the existing mock (PR [#1269](https://github.com/webdriverio/desktop-mobile/pull/1269))

## Project-wide changes - 2026-12-18

### Changed

- disable release notes contributors
- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))
- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))

## [@wdio/dioxus-service@2.0.0-next.4] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0-next.3...wdio-dioxus-service@v2.0.0-next.4)

### Changed

- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))

## [@wdio/tauri-service@2.0.0-next.4] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0-next.3...wdio-tauri-service@v2.0.0-next.4)

### Changed

- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))

## [@wdio/electron-service@11.0.0-next.4] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v11.0.0-next.3...wdio-electron-service@v11.0.0-next.4)

### Changed

- **dioxus,tauri,electron**: add [#1251](https://github.com/webdriverio/desktop-mobile/issues/1251), [#1108](https://github.com/webdriverio/desktop-mobile/issues/1108), [#1234](https://github.com/webdriverio/desktop-mobile/issues/1234) and [#1236](https://github.com/webdriverio/desktop-mobile/issues/1236) to the release notes (PR [#1274](https://github.com/webdriverio/desktop-mobile/pull/1274))

## Project-wide changes - 2026-12-18

### Changed

- skip the Tauri floor check on the standing release PR (PR [#1273](https://github.com/webdriverio/desktop-mobile/pull/1273))

## [@wdio/dioxus-bridge@2.0.0-next.2] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v2.0.0-next.1...wdio-dioxus-bridge@v2.0.0-next.2)

### Breaking

- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))

## [@wdio/dioxus-service@2.0.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0-next.2...wdio-dioxus-service@v2.0.0-next.3)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **dioxus**: align global options, browser-mode errors and standalone logDir with Tauri (PR [#1251](https://github.com/webdriverio/desktop-mobile/pull/1251) · closes [#1231](https://github.com/webdriverio/desktop-mobile/issues/1231))
- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))

## [wdio-dioxus-embedded-driver@2.0.0-next.2] - 2026-12-18

### Breaking

- **dioxus**: throw from switchWindow() for another window with the embedded driver (\#1233)

## [@wdio/tauri-service@2.0.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0-next.2...wdio-tauri-service@v2.0.0-next.3)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **tauri**: point browser.tauri.execute() at the session's window (PR [#1239](https://github.com/webdriverio/desktop-mobile/pull/1239) · closes [#1056](https://github.com/webdriverio/desktop-mobile/issues/1056))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))

### Changed

- **tauri,native-spy**: read every mock's call data in one eval per window (PR [#1108](https://github.com/webdriverio/desktop-mobile/pull/1108))

### Fixed

- **tauri**: start the session in the window the label names (PR [#1264](https://github.com/webdriverio/desktop-mobile/pull/1264) · closes [#1248](https://github.com/webdriverio/desktop-mobile/issues/1248))
- **tauri**: run a Linux async script in the selected frame (PR [#1240](https://github.com/webdriverio/desktop-mobile/pull/1240) · closes [#1025](https://github.com/webdriverio/desktop-mobile/issues/1025))

## [tauri-plugin-wdio-webdriver@2.0.0-next.2] - 2026-12-18

### Added

- **tauri**: run a direct eval with a session in that session's window (\#1265)

### Fixed

- **tauri**: run a Linux async script in the selected frame (\#1240, \#1025)

## [@wdio/flutter-service@1.0.0-next.8] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.7...wdio-flutter-service@v1.0.0-next.8)

### Breaking

- **react-native,flutter**: reset an existing mock when mock(target) is called again (PR [#1249](https://github.com/webdriverio/desktop-mobile/pull/1249) · closes [#1224](https://github.com/webdriverio/desktop-mobile/issues/1224))

## [@wdio/electron-service@11.0.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v11.0.0-next.2...wdio-electron-service@v11.0.0-next.3)

### Breaking

- **electron,tauri,dioxus**: throw when a mock is created on the multiremote root (PR [#1267](https://github.com/webdriverio/desktop-mobile/pull/1267) · closes [#1155](https://github.com/webdriverio/desktop-mobile/issues/1155))
- **electron,native-types**: keep the mock-update scheduler's hooks off the public mock type (PR [#1234](https://github.com/webdriverio/desktop-mobile/pull/1234))
- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))

### Changed

- **electron**: add [#1183](https://github.com/webdriverio/desktop-mobile/issues/1183) to the release notes (PR [#1232](https://github.com/webdriverio/desktop-mobile/pull/1232))

### Fixed

- **electron**: return the existing mock when mocking a class again (PR [#1236](https://github.com/webdriverio/desktop-mobile/pull/1236) · closes [#1216](https://github.com/webdriverio/desktop-mobile/issues/1216))

## [@wdio/native-spy@2.0.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v2.0.0-next.2...wdio-native-spy@v2.0.0-next.3)

### Breaking

- **electron**: throw when a mock's calls can't be read (PR [#1242](https://github.com/webdriverio/desktop-mobile/pull/1242) · closes [#1241](https://github.com/webdriverio/desktop-mobile/issues/1241))

### Changed

- **tauri,native-spy**: read every mock's call data in one eval per window (PR [#1108](https://github.com/webdriverio/desktop-mobile/pull/1108))

## [@wdio/native-types@3.0.0-next.3] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v3.0.0-next.2...wdio-native-types@v3.0.0-next.3)

### Breaking

- **dioxus**: align global options, browser-mode errors and standalone logDir with Tauri (PR [#1251](https://github.com/webdriverio/desktop-mobile/pull/1251) · closes [#1231](https://github.com/webdriverio/desktop-mobile/issues/1231))
- **electron,native-types**: keep the mock-update scheduler's hooks off the public mock type (PR [#1234](https://github.com/webdriverio/desktop-mobile/pull/1234))
- **dioxus**: throw from switchWindow() for another window with the embedded driver (PR [#1233](https://github.com/webdriverio/desktop-mobile/pull/1233))

## [@wdio/react-native-service@1.0.0-next.7] - 2026-12-18

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.6...wdio-react-native-service@v1.0.0-next.7)

### Breaking

- **react-native,flutter**: reset an existing mock when mock(target) is called again (PR [#1249](https://github.com/webdriverio/desktop-mobile/pull/1249) · closes [#1224](https://github.com/webdriverio/desktop-mobile/issues/1224))

## Project-wide changes - 2026-12-18

### Changed

- bump releasekit to v0.49.0 (PR [#1260](https://github.com/webdriverio/desktop-mobile/pull/1260))
- fall back to 7-Zip when the Windows runner has no unzip (PR [#1227](https://github.com/webdriverio/desktop-mobile/pull/1227))

## [@wdio/dioxus-service@2.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0-next.1...wdio-dioxus-service@v2.0.0-next.2)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **tauri,dioxus**: make create*Capabilities take full service options (PR [#1203](https://github.com/webdriverio/desktop-mobile/pull/1203) · closes [#1164](https://github.com/webdriverio/desktop-mobile/issues/1164))

### Changed

- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))

### Fixed

- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))

## [@wdio/tauri-service@2.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0-next.1...wdio-tauri-service@v2.0.0-next.2)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **tauri,dioxus**: make create*Capabilities take full service options (PR [#1203](https://github.com/webdriverio/desktop-mobile/pull/1203) · closes [#1164](https://github.com/webdriverio/desktop-mobile/issues/1164))

### Changed

- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))

### Fixed

- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))

## [@wdio/flutter-service@1.0.0-next.7] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.6...wdio-flutter-service@v1.0.0-next.7)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))

## [@wdio/electrobun-service@0.4.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.4.0-next.1...wdio-electrobun-service@v0.4.0-next.2)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **electrobun**: reset an existing mock when mock(target) is called again (PR [#1225](https://github.com/webdriverio/desktop-mobile/pull/1225) · closes [#1223](https://github.com/webdriverio/desktop-mobile/issues/1223))

### Fixed

- enforce classic WebDriver in native mode across desktop launchers (PR [#1194](https://github.com/webdriverio/desktop-mobile/pull/1194))

## [@wdio/electron-service@11.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v11.0.0-next.1...wdio-electron-service@v11.0.0-next.2)

### Breaking

- **electron**: rename ElectronStandaloneCapability to ElectronCapabilities (PR [#1230](https://github.com/webdriverio/desktop-mobile/pull/1230))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **electron**: match the bulk mock methods' target by whole name or * wildcard (PR [#1183](https://github.com/webdriverio/desktop-mobile/pull/1183))
- **electron**: remove native mocks on mockRestore() (PR [#1214](https://github.com/webdriverio/desktop-mobile/pull/1214) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))
- **electron**: unregister browser-mode channels on mockRestore() (PR [#1208](https://github.com/webdriverio/desktop-mobile/pull/1208) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))

### Changed

- add the release notes and migration guides for the WebdriverIO v10 support releases (PR [#1092](https://github.com/webdriverio/desktop-mobile/pull/1092))

### Fixed

- **electron**: ignore repeat mockRestore() calls in browser mode (PR [#1215](https://github.com/webdriverio/desktop-mobile/pull/1215))

## [@wdio/native-mobile-core@2.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v2.0.0-next.1...wdio-native-mobile-core@v2.0.0-next.2)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))

## [@wdio/native-spy@2.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v2.0.0-next.1...wdio-native-spy@v2.0.0-next.2)

### Fixed

- **tauri,dioxus**: register browser-mode mocks in the page again when mock() is called after navigation (PR [#1197](https://github.com/webdriverio/desktop-mobile/pull/1197) · closes [#1174](https://github.com/webdriverio/desktop-mobile/issues/1174))

## [@wdio/native-types@3.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v3.0.0-next.1...wdio-native-types@v3.0.0-next.2)

### Breaking

- **electron**: rename ElectronStandaloneCapability to ElectronCapabilities (PR [#1230](https://github.com/webdriverio/desktop-mobile/pull/1230))
- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))
- **electron**: match the bulk mock methods' target by whole name or * wildcard (PR [#1183](https://github.com/webdriverio/desktop-mobile/pull/1183))

## [@wdio/native-utils@3.0.0-next.2] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v3.0.0-next.1...wdio-native-utils@v3.0.0-next.2)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))

## [@wdio/react-native-service@1.0.0-next.6] - 2026-12-10

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.5...wdio-react-native-service@v1.0.0-next.6)

### Breaking

- merge standalone service options the same way in every service (PR [#1206](https://github.com/webdriverio/desktop-mobile/pull/1206))
- **tauri,dioxus,electrobun,react-native,flutter**: match the bulk mock methods' target by whole name or * wildcard (PR [#1229](https://github.com/webdriverio/desktop-mobile/pull/1229) · closes [#1226](https://github.com/webdriverio/desktop-mobile/issues/1226))
- **tauri,dioxus,electrobun,react-native,flutter**: remove the *MocksPrefix options (PR [#1228](https://github.com/webdriverio/desktop-mobile/pull/1228) · closes [#1205](https://github.com/webdriverio/desktop-mobile/issues/1205))

## [@wdio/dioxus-bridge@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v2.0.0-next.0...wdio-dioxus-bridge@v2.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

## [@wdio/dioxus-service@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v2.0.0-next.0...wdio-dioxus-service@v2.0.0-next.1)

### Breaking

- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- improve action updater to handle sha pinning (PR [#1158](https://github.com/webdriverio/desktop-mobile/pull/1158))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- make the v10 checks fail when the fix they cover is reverted (PR [#1000](https://github.com/webdriverio/desktop-mobile/pull/1000))

### Fixed

- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))

## [wdio-dioxus-driver@1.1.1-next.1] - 2026-12-03

### Changed

- update dependencies across multiple packages (\#1142)

## [wdio-dioxus-embedded-driver@2.0.0-next.1] - 2026-12-03

### Breaking

- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (\#1104)
- **tauri,dioxus**: make Element Clear fire the events chromedriver does (\#1094)

### Changed

- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- forbid nested ternaries in Biome (\#1153)
- update dependencies across multiple packages (\#1142)
- **dioxus**: say an uncancelled submit doesn't navigate the page (\#1009)

### Fixed

- **dioxus**: stop the screenshot error pointing at the external provider (\#1093)

## [wdio-dioxus@2.0.0-next.1] - 2026-12-03

### Changed

- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- update dependencies across multiple packages (\#1142)

## [@wdio/tauri-plugin@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v2.0.0-next.0...wdio-tauri-plugin@v2.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- **tauri**: check that triggerDeeplink emits on the app's main thread (PR [#1088](https://github.com/webdriverio/desktop-mobile/pull/1088))

### Fixed

- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- **tauri**: declare the Rust versions the plugins need (PR [#1002](https://github.com/webdriverio/desktop-mobile/pull/1002))

## [@wdio/tauri-service@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v2.0.0-next.0...wdio-tauri-service@v2.0.0-next.1)

### Breaking

- **electron,tauri**: drop browser re-export from \@wdio/globals (PR [#1169](https://github.com/webdriverio/desktop-mobile/pull/1169))
- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (PR [#1104](https://github.com/webdriverio/desktop-mobile/pull/1104))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- **tauri**: update mocks one at a time, whatever platform the test runner is on (PR [#1096](https://github.com/webdriverio/desktop-mobile/pull/1096))
- **tauri**: read the version current msedgedriver prints (PR [#1123](https://github.com/webdriverio/desktop-mobile/pull/1123))
- **tauri**: extract the downloaded msedgedriver without Expand-Archive (PR [#1130](https://github.com/webdriverio/desktop-mobile/pull/1130))

## [tauri-plugin-wdio-webdriver@2.0.0-next.1] - 2026-12-03

### Breaking

- **tauri,dioxus**: start the Tauri embedded server only when asked, and refuse requests from other hosts and from browsers (\#1104)
- **tauri,dioxus**: make Element Clear fire the events chromedriver does (\#1094)

### Changed

- **tauri-plugin-webdriver**: update rust-version from 1.83 to 1.92 in Cargo.toml (\#1191)
- update dependencies across multiple packages to latest versions (\#1187)
- rework the documentation and publish the WebdriverIO v9/v10 support policy (\#1087)
- forbid nested ternaries in Biome (\#1153)
- update dependencies across multiple packages (\#1142)

### Fixed

- **tauri**: report script exceptions on Windows instead of returning null (\#1097)
- **tauri**: keep concurrent Find Elements requests from returning each other's elements (\#1102)
- **tauri**: declare the Rust versions the plugins need (\#1002)
- **tauri**: report a script timeout when a Linux async script never calls done (\#1035)

## [@wdio/flutter-service@1.0.0-next.6] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.5...wdio-flutter-service@v1.0.0-next.6)

### Added

- **electron**: export the service's option and capability types (PR [#1178](https://github.com/webdriverio/desktop-mobile/pull/1178))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

## [@wdio/electrobun-service@0.4.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.4.0-next.0...wdio-electrobun-service@v0.4.0-next.1)

### Breaking

- **electrobun**: gate the Linux console capture on captureFrontendLogs, and drop the options the service ignores (PR [#1167](https://github.com/webdriverio/desktop-mobile/pull/1167))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))

## [@wdio/electron-service@11.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v11.0.0-next.0...wdio-electron-service@v11.0.0-next.1)

### Breaking

- **electron**: preserve repeated arguments when combining chromeOptions and appArgs (PR [#1160](https://github.com/webdriverio/desktop-mobile/pull/1160) · closes [#957](https://github.com/webdriverio/desktop-mobile/issues/957))
- **electron,tauri**: drop browser re-export from \@wdio/globals (PR [#1169](https://github.com/webdriverio/desktop-mobile/pull/1169))
- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))
- **electron**: copy API mocks' results from the app instead of rerunning their implementation (PR [#1141](https://github.com/webdriverio/desktop-mobile/pull/1141))
- **electron**: make every class constructor mock operation reach the app (PR [#1132](https://github.com/webdriverio/desktop-mobile/pull/1132) · closes [#1131](https://github.com/webdriverio/desktop-mobile/issues/1131))

### Added

- **electron**: export the service's option and capability types (PR [#1178](https://github.com/webdriverio/desktop-mobile/pull/1178))
- **electron**: warn when the only app build found can't run on this machine (PR [#1045](https://github.com/webdriverio/desktop-mobile/pull/1045))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))
- **electron**: check that a class mock is created and stored in its own instance (PR [#1086](https://github.com/webdriverio/desktop-mobile/pull/1086))
- make the v10 checks fail when the fix they cover is reverted (PR [#1000](https://github.com/webdriverio/desktop-mobile/pull/1000))

### Fixed

- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))

## [@wdio/native-cdp-bridge@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v2.0.0-next.0...wdio-native-cdp-bridge@v2.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

## [@wdio/native-core@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v2.0.0-next.0...wdio-native-core@v2.0.0-next.1)

### Breaking

- **dioxus,electron**: name each failing instance when a multiremote root command fails (PR [#1146](https://github.com/webdriverio/desktop-mobile/pull/1146))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- reject multiremote instances that share one capabilities object (PR [#1179](https://github.com/webdriverio/desktop-mobile/pull/1179))
- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))

## [@wdio/native-mobile-core@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v2.0.0-next.0...wdio-native-mobile-core@v2.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

## [@wdio/native-spy@2.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v2.0.0-next.0...wdio-native-spy@v2.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

## [@wdio/native-types@3.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v3.0.0-next.0...wdio-native-types@v3.0.0-next.1)

### Breaking

- **electrobun**: gate the Linux console capture on captureFrontendLogs, and drop the options the service ignores (PR [#1167](https://github.com/webdriverio/desktop-mobile/pull/1167))
- **native-types**: type the multiremote root's service APIs as one result per instance (PR [#1099](https://github.com/webdriverio/desktop-mobile/pull/1099))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))

## [@wdio/native-utils@3.0.0-next.1] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v3.0.0-next.0...wdio-native-utils@v3.0.0-next.1)

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- use mergeEnv when layering user env over process.env (PR [#1161](https://github.com/webdriverio/desktop-mobile/pull/1161))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))
- declare the packages the published types import, and check the manifests and installs (PR [#1090](https://github.com/webdriverio/desktop-mobile/pull/1090))

## [@wdio/react-native-service@1.0.0-next.5] - 2026-12-03

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.4...wdio-react-native-service@v1.0.0-next.5)

### Added

- **electron**: export the service's option and capability types (PR [#1178](https://github.com/webdriverio/desktop-mobile/pull/1178))

### Changed

- update dependencies across multiple packages to latest versions (PR [#1187](https://github.com/webdriverio/desktop-mobile/pull/1187))
- rework the documentation and publish the WebdriverIO v9/v10 support policy (PR [#1087](https://github.com/webdriverio/desktop-mobile/pull/1087))
- forbid nested ternaries in Biome (PR [#1153](https://github.com/webdriverio/desktop-mobile/pull/1153))
- update dependencies across multiple packages (PR [#1142](https://github.com/webdriverio/desktop-mobile/pull/1142))

### Fixed

- **electron,electrobun,react-native,dioxus**: call string function sources via isFunctionSource (PR [#1168](https://github.com/webdriverio/desktop-mobile/pull/1168))
- **native-utils,electron,react-native,electrobun,tauri**: share string script wrapper and handle comments and leading newlines (PR [#1151](https://github.com/webdriverio/desktop-mobile/pull/1151))

## [@wdio/dioxus-bridge@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v1.1.0...wdio-dioxus-bridge@v2.0.0-next.0)

### Changed

- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **tauri,dioxus**: install the element helpers once per page, not in every script (PR [#977](https://github.com/webdriverio/desktop-mobile/pull/977) · closes [#972](https://github.com/webdriverio/desktop-mobile/issues/972))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **dioxus-bridge**: rebuild the committed guest-js bundle (PR [#861](https://github.com/webdriverio/desktop-mobile/pull/861))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))
- **BREAKING** **dioxus**: remove the bridge's with-bridge feature (PR [#719](https://github.com/webdriverio/desktop-mobile/pull/719))
- check Rust formatting with rustfmt (PR [#727](https://github.com/webdriverio/desktop-mobile/pull/727))

### Fixed

- **BREAKING** **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (PR [#965](https://github.com/webdriverio/desktop-mobile/pull/965))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/dioxus-service@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v1.1.0...wdio-dioxus-service@v2.0.0-next.0)

### Added

- **BREAKING** **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))
- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **dioxus**: correct appBinaryPath's precedence and tighten the appArgs note (PR [#959](https://github.com/webdriverio/desktop-mobile/pull/959))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- test Dioxus on Weston as well as Xvfb (PR [#840](https://github.com/webdriverio/desktop-mobile/pull/840))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **dioxus**: fold platform support into the quick start (PR [#834](https://github.com/webdriverio/desktop-mobile/pull/834))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (PR [#1041](https://github.com/webdriverio/desktop-mobile/pull/1041) · closes [#1014](https://github.com/webdriverio/desktop-mobile/issues/1014))
- **BREAKING** **dioxus**: throw from triggerDeeplink() in browser mode (PR [#1058](https://github.com/webdriverio/desktop-mobile/pull/1058) · closes [#1057](https://github.com/webdriverio/desktop-mobile/issues/1057))
- **BREAKING** **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **BREAKING** **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (PR [#965](https://github.com/webdriverio/desktop-mobile/pull/965))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **dioxus**: return each instance's result from execute on the multiremote root (PR [#955](https://github.com/webdriverio/desktop-mobile/pull/955))
- **BREAKING** **dioxus**: resolve driverProvider for each capability (PR [#949](https://github.com/webdriverio/desktop-mobile/pull/949))
- **BREAKING** **dioxus,native-types**: pass 'dioxus:options'.args to the app and drop webviewOptions (PR [#946](https://github.com/webdriverio/desktop-mobile/pull/946) · closes [#938](https://github.com/webdriverio/desktop-mobile/issues/938))
- **BREAKING** **dioxus**: give each multiremote instance its own mocks (PR [#921](https://github.com/webdriverio/desktop-mobile/pull/921) · closes [#905](https://github.com/webdriverio/desktop-mobile/issues/905))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **BREAKING** **tauri,dioxus**: allocate embedded instance ports with get-port (PR [#807](https://github.com/webdriverio/desktop-mobile/pull/807))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [wdio-dioxus-driver@1.1.1-next.0] - 2026-11-08

### Changed

- update dependencies across multiple packages (\#982)
- check Rust formatting with rustfmt (\#727)

### Fixed

- CI follow-ups for the dependency update (\#829)

## [wdio-dioxus-embedded-driver@2.0.0-next.0] - 2026-11-08

### Added

- **BREAKING** **tauri,dioxus**: move focus on Tab in the embedded drivers, and press Tab for a tab character (\#924)

### Changed

- **dioxus,tauri**: check focus events in windows without OS focus (\#1004)
- update dependencies across multiple packages (\#982)
- **tauri,dioxus**: install the element helpers once per page, not in every script (\#977, \#972)
- **dioxus**: drop the claim that the external provider supports screenshots (\#960)
- check Rust formatting with rustfmt (\#727)

### Fixed

- **BREAKING** **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (\#1041, \#1014)
- **BREAKING** **tauri,dioxus**: release held keys and pointer buttons in reverse press order (\#978)
- **BREAKING** **tauri,dioxus**: return a DOM element in a script result as an element reference (\#1016)
- **BREAKING** **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)
- **BREAKING** **tauri,dioxus**: fire change once focus leaves a field key actions edited (\#964)
- **BREAKING** **tauri,dioxus**: send and type the shifted character with Shift held in the embedded drivers (\#919, \#894)
- **BREAKING** **dioxus**: press special keys in Element Send Keys instead of writing them into the element (\#922, \#912)
- **BREAKING** **dioxus**: type, delete and break lines from key actions in the embedded driver (\#920, \#906)
- **BREAKING** **tauri,dioxus**: click a focused button on Enter and Space in the embedded drivers (\#910)
- **BREAKING** **tauri,dioxus**: submit an input's form on Enter in the embedded drivers (\#898)
- **BREAKING** **dioxus**: send browser key codes, Shift, and newline and backspace as keys (\#897, \#888)
- **BREAKING** **dioxus**: fail screenshots as unsupported instead of returning a blank image (\#891, \#739)
- **BREAKING** **dioxus**: fire change when focus leaves, not during Clear and Send Keys (\#871)
- CI follow-ups for the dependency update (\#829)

## [wdio-dioxus@2.0.0-next.0] - 2026-11-08

### Changed

- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (\#818)
- check Rust formatting with rustfmt (\#727)

### Fixed

- **BREAKING** **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)

## [@wdio/tauri-plugin@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v1.5.1...wdio-tauri-plugin@v2.0.0-next.0)

### Changed

- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (PR [#818](https://github.com/webdriverio/desktop-mobile/pull/818))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **BREAKING** **tauri**: one tested tauri floor, ^2.10 (PR [#799](https://github.com/webdriverio/desktop-mobile/pull/799))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))
- check Rust formatting with rustfmt (PR [#727](https://github.com/webdriverio/desktop-mobile/pull/727))

### Fixed

- **BREAKING** **tauri**: let mocks see the commands the app invokes in native mode (PR [#1017](https://github.com/webdriverio/desktop-mobile/pull/1017) · closes [#887](https://github.com/webdriverio/desktop-mobile/issues/887))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **BREAKING** **tauri**: emit triggerDeeplink's event on the app's main thread (PR [#857](https://github.com/webdriverio/desktop-mobile/pull/857))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/tauri-service@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v1.5.1...wdio-tauri-service@v2.0.0-next.0)

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **tauri**: drop review guards and tests for unlikely cases (PR [#1037](https://github.com/webdriverio/desktop-mobile/pull/1037))
- **tauri**: send async scripts through the embedded driver's execute_async_script (PR [#1008](https://github.com/webdriverio/desktop-mobile/pull/1008))
- **tauri,dioxus**: install the element helpers once per page, not in every script (PR [#977](https://github.com/webdriverio/desktop-mobile/pull/977) · closes [#972](https://github.com/webdriverio/desktop-mobile/issues/972))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **tauri**: stub describeDisplay in the launcher integration tests (PR [#895](https://github.com/webdriverio/desktop-mobile/pull/895))
- **tauri**: test Tauri on Weston as well as Xvfb (PR [#879](https://github.com/webdriverio/desktop-mobile/pull/879))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **tauri**: fold platform support into the quick start (PR [#837](https://github.com/webdriverio/desktop-mobile/pull/837))
- format the CI flake log and Tauri configuration page (PR [#854](https://github.com/webdriverio/desktop-mobile/pull/854))
- **tauri**: clarify startTimeout and logLevel (PR [#839](https://github.com/webdriverio/desktop-mobile/pull/839))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))
- **BREAKING** **native-types,tauri**: remove the unused commandTimeout option (PR [#832](https://github.com/webdriverio/desktop-mobile/pull/832))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **tauri**: drop the redundant triggerDeeplink provider fallback (PR [#811](https://github.com/webdriverio/desktop-mobile/pull/811))
- **BREAKING** **tauri**: one tested tauri floor, ^2.10 (PR [#799](https://github.com/webdriverio/desktop-mobile/pull/799))
- **BREAKING** **tauri**: pick the triggerDeeplink path from the worker's provider (PR [#804](https://github.com/webdriverio/desktop-mobile/pull/804) · closes [#701](https://github.com/webdriverio/desktop-mobile/issues/701))
- **BREAKING** **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (PR [#802](https://github.com/webdriverio/desktop-mobile/pull/802))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **tauri**: return a DOM element in an external-provider browser.tauri.execute() result as an element reference (PR [#1049](https://github.com/webdriverio/desktop-mobile/pull/1049))
- **BREAKING** **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (PR [#1041](https://github.com/webdriverio/desktop-mobile/pull/1041) · closes [#1014](https://github.com/webdriverio/desktop-mobile/issues/1014))
- **BREAKING** **tauri**: return a DOM element in a browser.tauri.execute() result as an element reference (PR [#1042](https://github.com/webdriverio/desktop-mobile/pull/1042) · closes [#1028](https://github.com/webdriverio/desktop-mobile/issues/1028), [#1028](https://github.com/webdriverio/desktop-mobile/issues/1028))
- **BREAKING** **tauri**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1010](https://github.com/webdriverio/desktop-mobile/pull/1010))
- **BREAKING** **tauri**: record a browser-mode mock's args alone, without a trailing null (PR [#1022](https://github.com/webdriverio/desktop-mobile/pull/1022))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- **BREAKING** **tauri**: let mocks see the commands the app invokes in native mode (PR [#1017](https://github.com/webdriverio/desktop-mobile/pull/1017) · closes [#887](https://github.com/webdriverio/desktop-mobile/issues/887))
- **BREAKING** **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **BREAKING** **tauri,native-types**: type tauri:options.webviewOptions as msedgedriver's WebView2 options (PR [#958](https://github.com/webdriverio/desktop-mobile/pull/958))
- **BREAKING** **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **BREAKING** **tauri**: give each multiremote instance its own windowLabel and reject mixed driver providers (PR [#950](https://github.com/webdriverio/desktop-mobile/pull/950))
- **BREAKING** **tauri**: apply each multiremote instance's own mock options to its mocks (PR [#930](https://github.com/webdriverio/desktop-mobile/pull/930))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** **tauri**: give each multiremote instance its own mocks (PR [#899](https://github.com/webdriverio/desktop-mobile/pull/899) · closes [#849](https://github.com/webdriverio/desktop-mobile/issues/849))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **BREAKING** **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- **tauri,native-utils**: report a Wayland display in the launcher logs and say which variable is set (PR [#890](https://github.com/webdriverio/desktop-mobile/pull/890))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **BREAKING** **tauri**: emit triggerDeeplink's event on the app's main thread (PR [#857](https://github.com/webdriverio/desktop-mobile/pull/857))
- **BREAKING** **tauri**: deliver triggerDeeplink to the app's deep-link handler (PR [#826](https://github.com/webdriverio/desktop-mobile/pull/826) · closes [#805](https://github.com/webdriverio/desktop-mobile/issues/805))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- **tauri**: honour logLevel for tauri-driver output (PR [#825](https://github.com/webdriverio/desktop-mobile/pull/825))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **BREAKING** **tauri,dioxus**: allocate embedded instance ports with get-port (PR [#807](https://github.com/webdriverio/desktop-mobile/pull/807))
- **tauri**: treat an unset driverProvider as embedded in the worker (PR [#806](https://github.com/webdriverio/desktop-mobile/pull/806))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [tauri-plugin-wdio-webdriver@2.0.0-next.0] - 2026-11-08

### Added

- **BREAKING** **tauri,dioxus**: move focus on Tab in the embedded drivers, and press Tab for a tab character (\#924)

### Changed

- **dioxus,tauri**: check focus events in windows without OS focus (\#1004)
- update dependencies across multiple packages (\#982)
- **tauri,dioxus**: install the element helpers once per page, not in every script (\#977, \#972)
- **tauri**: disable unused objc2 default features (\#865)
- **tauri**: fold platform support into the quick start (\#837)
- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (\#818)
- **BREAKING** **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (\#802)
- check Rust formatting with rustfmt (\#727)

### Fixed

- **BREAKING** **tauri,dioxus**: fire the owed change before the page's capture blur listeners, and send click as non-primary (\#1041, \#1014)
- **BREAKING** **tauri**: return a DOM element in a browser.tauri.execute() result as an element reference (\#1042, \#1028, \#1028)
- **BREAKING** **tauri,dioxus**: release held keys and pointer buttons in reverse press order (\#978)
- **BREAKING** **tauri,dioxus**: return a DOM element in a script result as an element reference (\#1016)
- **BREAKING** **tauri,dioxus**: emulate page focus in WebView2, so focus moves fire focus and blur in a background window (\#965)
- **BREAKING** **tauri,dioxus**: fire change once focus leaves a field key actions edited (\#964)
- **BREAKING** **tauri,dioxus**: send and type the shifted character with Shift held in the embedded drivers (\#919, \#894)
- **BREAKING** **tauri,dioxus**: click a focused button on Enter and Space in the embedded drivers (\#910)
- **BREAKING** **tauri,dioxus**: submit an input's form on Enter in the embedded drivers (\#898)
- **BREAKING** **tauri**: send browser key codes for printable keys (\#828, \#756)
- **BREAKING** **dioxus**: fire change when focus leaves, not during Clear and Send Keys (\#871)
- **BREAKING** **tauri**: fire change when focus leaves a field or Enter commits it, not during Send Keys (\#827, \#738)
- CI follow-ups for the dependency update (\#829)
- **tauri**: run macOS async scripts through the polling sync path (\#796)

## [@wdio/flutter-service@1.0.0-next.5] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.4...wdio-flutter-service@v1.0.0-next.5)

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/electrobun-service@0.4.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.3.1...wdio-electrobun-service@v0.4.0-next.0)

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **electrobun**: drop execute's cleanup guards for rare cases and the per-reference check (PR [#1061](https://github.com/webdriverio/desktop-mobile/pull/1061))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- **BREAKING** **electrobun**: return a DOM element in a browser.electrobun.execute() result as an element reference (PR [#1048](https://github.com/webdriverio/desktop-mobile/pull/1048))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **BREAKING** **electrobun**: resolve the CDP connection options and mode per multiremote instance (PR [#948](https://github.com/webdriverio/desktop-mobile/pull/948))
- **BREAKING** **electrobun**: apply the clearMocks, resetMocks and restoreMocks options before each test (PR [#933](https://github.com/webdriverio/desktop-mobile/pull/933))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **electrobun**: keep Linux apps on X11, starting Xvfb only without an X display (PR [#795](https://github.com/webdriverio/desktop-mobile/pull/795))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/electron-service@11.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v10.4.1...wdio-electron-service@v11.0.0-next.0)

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update WebdriverIO and related dependencies to version 10.2.0 (PR [#1059](https://github.com/webdriverio/desktop-mobile/pull/1059))
- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- **electron**: run the unit tests in Node, which none of them needs jsdom for (PR [#1062](https://github.com/webdriverio/desktop-mobile/pull/1062))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- pin the next catalog's WebdriverIO packages to their upcoming release (PR [#1031](https://github.com/webdriverio/desktop-mobile/pull/1031))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **electron**: test Electron on Weston as well as Xvfb (PR [#876](https://github.com/webdriverio/desktop-mobile/pull/876))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- use WebdriverIO v10's display server (PR [#809](https://github.com/webdriverio/desktop-mobile/pull/809))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- **BREAKING** **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **BREAKING** **electron,native-types**: find electron-builder apps built for Windows ARM64 or ia32, and prefer the host arch (PR [#1039](https://github.com/webdriverio/desktop-mobile/pull/1039))
- **BREAKING** **electron**: reset an existing mock when browser-mode mock(channel) is called again (PR [#1024](https://github.com/webdriverio/desktop-mobile/pull/1024) · closes [#1023](https://github.com/webdriverio/desktop-mobile/issues/1023))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **BREAKING** **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **BREAKING** **electron**: apply each multiremote instance's own mode, log capture and deeplink options (PR [#952](https://github.com/webdriverio/desktop-mobile/pull/952))
- **BREAKING** **electron**: give each multiremote instance its own mocks (PR [#923](https://github.com/webdriverio/desktop-mobile/pull/923))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **electron,native-cdp-bridge**: report the CDP bridge connection error (PR [#814](https://github.com/webdriverio/desktop-mobile/pull/814))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/native-cdp-bridge@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v1.3.1...wdio-native-cdp-bridge@v2.0.0-next.0)

### Changed

- update \@releasekit/release and other dependencies (PR [#1066](https://github.com/webdriverio/desktop-mobile/pull/1066))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **native-cdp-bridge**: preserve wait-port rejection messages instead of reporting a port timeout (PR [#881](https://github.com/webdriverio/desktop-mobile/pull/881))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **electron,native-cdp-bridge**: report the CDP bridge connection error (PR [#814](https://github.com/webdriverio/desktop-mobile/pull/814))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/native-core@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v1.3.1...wdio-native-core@v2.0.0-next.0)

### Changed

- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **native-core**: describe how DriverProcess starts and stops drivers on Windows (PR [#968](https://github.com/webdriverio/desktop-mobile/pull/968))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- share the multiremote wiring helpers (normaliseInstanceCaps, forEachInstance) (PR [#900](https://github.com/webdriverio/desktop-mobile/pull/900))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- typecheck the services against WebdriverIO v9's getInstance() types (PR [#918](https://github.com/webdriverio/desktop-mobile/pull/918) · closes [#903](https://github.com/webdriverio/desktop-mobile/issues/903))
- **native-core**: reject concurrent use of an active managed dev server (PR [#864](https://github.com/webdriverio/desktop-mobile/pull/864))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/native-mobile-core@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v1.2.1...wdio-native-mobile-core@v2.0.0-next.0)

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))

## [@wdio/native-spy@2.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v1.4.1...wdio-native-spy@v2.0.0-next.0)

### Added

- **BREAKING** **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))

### Changed

- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- **BREAKING** **tauri**: record a browser-mode mock's args alone, without a trailing null (PR [#1022](https://github.com/webdriverio/desktop-mobile/pull/1022))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))

## [@wdio/native-types@3.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v2.6.1...wdio-native-types@v3.0.0-next.0)

### Added

- **BREAKING** **dioxus**: add mock.withImplementation (PR [#901](https://github.com/webdriverio/desktop-mobile/pull/901))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **native-types**: document Tauri's mock.withImplementation (PR [#914](https://github.com/webdriverio/desktop-mobile/pull/914))
- **BREAKING** **native-types,tauri**: remove the unused commandTimeout option (PR [#832](https://github.com/webdriverio/desktop-mobile/pull/832))
- update deps (PR [#803](https://github.com/webdriverio/desktop-mobile/pull/803))
- **BREAKING** **tauri,native-types**: remove driverProvider 'official' and the unused command helpers (PR [#802](https://github.com/webdriverio/desktop-mobile/pull/802))
- **BREAKING** **native-types,electron**: remove the deprecated mock overloads (PR [#801](https://github.com/webdriverio/desktop-mobile/pull/801))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **dioxus,electron**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1043](https://github.com/webdriverio/desktop-mobile/pull/1043) · closes [#1013](https://github.com/webdriverio/desktop-mobile/issues/1013))
- **BREAKING** **electron,native-types**: find electron-builder apps built for Windows ARM64 or ia32, and prefer the host arch (PR [#1039](https://github.com/webdriverio/desktop-mobile/pull/1039))
- **BREAKING** **tauri**: reject a multiremote triggerDeeplink that the OS can't deliver (PR [#1010](https://github.com/webdriverio/desktop-mobile/pull/1010))
- **tauri**: target the window a mock was registered in (PR [#869](https://github.com/webdriverio/desktop-mobile/pull/869))
- **BREAKING** **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **BREAKING** **dioxus,tauri,electrobun,electron,native-core,native-types**: resolve browser mode per capability (PR [#953](https://github.com/webdriverio/desktop-mobile/pull/953) · closes [#944](https://github.com/webdriverio/desktop-mobile/issues/944))
- **BREAKING** **tauri,native-types**: type tauri:options.webviewOptions as msedgedriver's WebView2 options (PR [#958](https://github.com/webdriverio/desktop-mobile/pull/958))
- **BREAKING** **native-types,tauri**: accept rootDir only on the Electron service (PR [#947](https://github.com/webdriverio/desktop-mobile/pull/947) · closes [#945](https://github.com/webdriverio/desktop-mobile/issues/945))
- **BREAKING** **dioxus,native-types**: pass 'dioxus:options'.args to the app and drop webviewOptions (PR [#946](https://github.com/webdriverio/desktop-mobile/pull/946) · closes [#938](https://github.com/webdriverio/desktop-mobile/issues/938))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **BREAKING** **native-types**: narrow TauriAPIs to the core.invoke that execute passes (PR [#860](https://github.com/webdriverio/desktop-mobile/pull/860) · closes [#859](https://github.com/webdriverio/desktop-mobile/issues/859))
- **tauri**: make native-mode emitEvent reach the app's listeners (PR [#858](https://github.com/webdriverio/desktop-mobile/pull/858))
- **native-cdp-bridge**: reject when debugger port wait times out (PR [#870](https://github.com/webdriverio/desktop-mobile/pull/870))
- **tauri,dioxus**: honour global startTimeout and log options in standalone init() (PR [#816](https://github.com/webdriverio/desktop-mobile/pull/816))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- **tauri,electron**: stop calling executeAsync, which WebdriverIO v10 removed (PR [#794](https://github.com/webdriverio/desktop-mobile/pull/794))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))

## [@wdio/native-utils@3.0.0-next.0] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v2.8.1...wdio-native-utils@v3.0.0-next.0)

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- share runThenSync between the Tauri, Dioxus and Electron mocks (PR [#917](https://github.com/webdriverio/desktop-mobile/pull/917))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **native-utils**: move the error helpers out of the teardown module (PR [#856](https://github.com/webdriverio/desktop-mobile/pull/856))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **tauri,native-types**: pass appArgs and env to the app with every driver provider (PR [#951](https://github.com/webdriverio/desktop-mobile/pull/951) · closes [#936](https://github.com/webdriverio/desktop-mobile/issues/936))
- **BREAKING** await async withImplementation callbacks and correct execute's types and docs (PR [#896](https://github.com/webdriverio/desktop-mobile/pull/896))
- **BREAKING** standalone init() stops tying connectionRetryTimeout to startTimeout, and cleanup() runs one order (PR [#883](https://github.com/webdriverio/desktop-mobile/pull/883))
- **tauri,native-utils**: report a Wayland display in the launcher logs and say which variable is set (PR [#890](https://github.com/webdriverio/desktop-mobile/pull/890))
- **native-utils**: count a Wayland display in the display diagnostic (PR [#878](https://github.com/webdriverio/desktop-mobile/pull/878))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- take \@wdio/logger as a peer so services share the WebdriverIO log file (PR [#724](https://github.com/webdriverio/desktop-mobile/pull/724))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/react-native-service@1.0.0-next.4] - 2026-11-08

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.3...wdio-react-native-service@v1.0.0-next.4)

### Added

- **native-utils**: add shared severeServiceError(message, cause) helper (PR [#835](https://github.com/webdriverio/desktop-mobile/pull/835))

### Changed

- **BREAKING** require WebdriverIO 9.33 or 10.2 as peers (PR [#1015](https://github.com/webdriverio/desktop-mobile/pull/1015))
- update dependencies across multiple packages (PR [#982](https://github.com/webdriverio/desktop-mobile/pull/982))
- **BREAKING** require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package (PR [#916](https://github.com/webdriverio/desktop-mobile/pull/916))
- **biome**: require braces around if, else and loop bodies (PR [#851](https://github.com/webdriverio/desktop-mobile/pull/851))
- **BREAKING** take webdriverio and \@wdio/* as optional peers (PR [#798](https://github.com/webdriverio/desktop-mobile/pull/798))
- **BREAKING** require Node.js 22.19 on every package (PR [#797](https://github.com/webdriverio/desktop-mobile/pull/797))

### Fixed

- **BREAKING** **native-spy,electron,electrobun,react-native**: keep undefined arguments in mock call data (PR [#1044](https://github.com/webdriverio/desktop-mobile/pull/1044) · closes [#1027](https://github.com/webdriverio/desktop-mobile/issues/1027))
- CI follow-ups for the dependency update (PR [#829](https://github.com/webdriverio/desktop-mobile/pull/829))
- support WebdriverIO v10's multiremote flag and command options (PR [#792](https://github.com/webdriverio/desktop-mobile/pull/792))
- finish mock and driver teardown after a failure, then report it (PR [#744](https://github.com/webdriverio/desktop-mobile/pull/744) · closes [#683](https://github.com/webdriverio/desktop-mobile/issues/683))

## [@wdio/dioxus-bridge@1.1.0] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-bridge@v1.0.0...wdio-dioxus-bridge@v1.1.0)

### Added

- **dioxus**: add single app crate `wdio-dioxus` (PR [#717](https://github.com/webdriverio/desktop-mobile/pull/717))

### Changed

- **dioxus**: set apps up with wdio-dioxus, and point the service's errors at it (PR [#777](https://github.com/webdriverio/desktop-mobile/pull/777))
- **deps**: bump the cargo-dependencies group across 7 directories with 8 updates (PR [#770](https://github.com/webdriverio/desktop-mobile/pull/770))
- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **deps**: bump the cargo-dependencies group across 6 directories with 2 updates (PR [#715](https://github.com/webdriverio/desktop-mobile/pull/715))
- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- **deps**: bump the cargo-dependencies group across 4 directories with 1 update (PR [#646](https://github.com/webdriverio/desktop-mobile/pull/646))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps**: bump the production-dependencies group across 1 directory with 16 updates (PR [#627](https://github.com/webdriverio/desktop-mobile/pull/627))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))
- **deps**: bump the cargo-dependencies group across 5 directories with 10 updates (PR [#616](https://github.com/webdriverio/desktop-mobile/pull/616))
- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (PR [#599](https://github.com/webdriverio/desktop-mobile/pull/599))
- update dependencies across multiple packages (incl. major versions) (PR [#585](https://github.com/webdriverio/desktop-mobile/pull/585))

### Fixed

- **dioxus**: make the setup docs and errors match what v1 supports (embedded driver only) (PR [#703](https://github.com/webdriverio/desktop-mobile/pull/703))

## [@wdio/dioxus-service@1.1.0] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-dioxus-service@v1.0.0...wdio-dioxus-service@v1.1.0)

### Changed

- **dioxus**: set apps up with wdio-dioxus, and point the service's errors at it (PR [#777](https://github.com/webdriverio/desktop-mobile/pull/777))
- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- import once in a beforeAll to fix the index.spec cold-import flake (PR [#662](https://github.com/webdriverio/desktop-mobile/pull/662))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- **dioxus**: de-version-pin service docs (PR [#651](https://github.com/webdriverio/desktop-mobile/pull/651) · closes [#647](https://github.com/webdriverio/desktop-mobile/issues/647))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))

### Fixed

- **dioxus**: pass the service-level windowLabel to the embedded driver (PR [#773](https://github.com/webdriverio/desktop-mobile/pull/773))
- **tauri,dioxus**: open standalone browser-mode sessions without a driver port (PR [#745](https://github.com/webdriverio/desktop-mobile/pull/745) · closes [#696](https://github.com/webdriverio/desktop-mobile/issues/696))
- **dioxus**: start the embedded driver only under the service, and say why startup failed (PR [#710](https://github.com/webdriverio/desktop-mobile/pull/710))
- **dioxus**: make the setup docs and errors match what v1 supports (embedded driver only) (PR [#703](https://github.com/webdriverio/desktop-mobile/pull/703))
- **tauri,electron,dioxus**: stop restoring mocks after the session is deleted (PR [#686](https://github.com/webdriverio/desktop-mobile/pull/686) · closes [#685](https://github.com/webdriverio/desktop-mobile/issues/685))
- **dioxus**: reap already-spawned embedded drivers on a later instance's pre-spawn failure (PR [#670](https://github.com/webdriverio/desktop-mobile/pull/670) · closes [#669](https://github.com/webdriverio/desktop-mobile/issues/669))

## [wdio-dioxus-driver@1.1.0] - 2026-10-24

### Added

- **dioxus**: add single app crate `wdio-dioxus` (\#717)

### Changed

- **deps**: bump the cargo-dependencies group across 7 directories with 8 updates (\#770)
- **deps**: bump the cargo-dependencies group across 6 directories with 2 updates (\#715)
- **release**: revert the unpublished \#642 release and fix standing-PR selection (\#707)
- release 17 package(s) (\#642)
- **deps**: bump the cargo-dependencies group across 5 directories with 5 updates (\#700)
- **deps**: bump the cargo-dependencies group across 5 directories with 10 updates (\#616)

### Fixed

- **dioxus**: make the setup docs and errors match what v1 supports (embedded driver only) (\#703)

## [wdio-dioxus-embedded-driver@1.1.0] - 2026-10-24

### Changed

- **dioxus**: set apps up with wdio-dioxus, and point the service's errors at it (\#777)
- **deps**: bump the cargo-dependencies group across 7 directories with 8 updates (\#770)
- **deps**: bump the cargo-dependencies group across 6 directories with 2 updates (\#715)
- **release**: revert the unpublished \#642 release and fix standing-PR selection (\#707)
- release 17 package(s) (\#642)
- **deps**: bump the cargo-dependencies group across 5 directories with 5 updates (\#700)
- **deps**: bump the cargo-dependencies group across 4 directories with 1 update (\#646)
- **deps**: bump the cargo-dependencies group across 5 directories with 10 updates (\#616)
- **deps**: bump the cargo-dependencies group across 2 directories with 3 updates (\#599)

### Fixed

- **dioxus**: start the embedded driver only under the service, and say why startup failed (\#710)
- **dioxus**: make the setup docs and errors match what v1 supports (embedded driver only) (\#703)

## wdio-dioxus@1.1.0 - 2026-10-24

_First release of wdio-dioxus._

### Added

- **dioxus**: add single app crate `wdio-dioxus` (\#717)

## [@wdio/tauri-plugin@1.5.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v1.5.0...wdio-tauri-plugin@v1.5.1)

### Changed

- **deps**: bump the cargo-dependencies group across 7 directories with 8 updates (PR [#770](https://github.com/webdriverio/desktop-mobile/pull/770))
- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- **tauri**: make the embedded WebDriver plugin desktop-only (PR [#758](https://github.com/webdriverio/desktop-mobile/pull/758))
- **tauri**: sync the crates' own versions in the committed Cargo.lock files (PR [#748](https://github.com/webdriverio/desktop-mobile/pull/748))

### Fixed

- **tauri**: ship generated permission files in the plugin crates (PR [#743](https://github.com/webdriverio/desktop-mobile/pull/743) · closes [#730](https://github.com/webdriverio/desktop-mobile/issues/730))

## [@wdio/tauri-service@1.5.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v1.5.0...wdio-tauri-service@v1.5.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **biome**: flag barrel files outside package entry points (PR [#729](https://github.com/webdriverio/desktop-mobile/pull/729))

### Fixed

- **tauri,electrobun**: name the right WebKitWebDriver package for each Linux distro (PR [#771](https://github.com/webdriverio/desktop-mobile/pull/771))
- **tauri,dioxus**: open standalone browser-mode sessions without a driver port (PR [#745](https://github.com/webdriverio/desktop-mobile/pull/745) · closes [#696](https://github.com/webdriverio/desktop-mobile/issues/696))

## [tauri-plugin-wdio-webdriver@1.5.1] - 2026-10-24

### Changed

- **deps**: bump the cargo-dependencies group across 7 directories with 8 updates (\#770)
- **tauri**: make the embedded WebDriver plugin desktop-only (\#758)
- **tauri**: sync the crates' own versions in the committed Cargo.lock files (\#748)

### Fixed

- **tauri**: let Close Window request a close the app can prevent (\#772, \#737)
- **tauri,electrobun**: name the right WebKitWebDriver package for each Linux distro (\#771)
- **tauri**: dispatch PointerEvents for embedded pointer actions (\#746, \#736)
- **tauri**: ship generated permission files in the plugin crates (\#743, \#730)
- **tauri**: map every WebDriver special key and stop typing them as text (\#747, \#735)

## [@wdio/flutter-service@1.0.0-next.4] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.3...wdio-flutter-service@v1.0.0-next.4)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

## [@wdio/electrobun-service@0.3.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.3.0...wdio-electrobun-service@v0.3.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

### Fixed

- **tauri,electrobun**: name the right WebKitWebDriver package for each Linux distro (PR [#771](https://github.com/webdriverio/desktop-mobile/pull/771))

## [@wdio/electron-service@10.4.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v10.4.0...wdio-electron-service@v10.4.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **biome**: flag barrel files outside package entry points (PR [#729](https://github.com/webdriverio/desktop-mobile/pull/729))

## [@wdio/native-cdp-bridge@1.3.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v1.3.0...wdio-native-cdp-bridge@v1.3.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

## [@wdio/native-core@1.3.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v1.3.0...wdio-native-core@v1.3.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- **biome**: flag console in package source (PR [#726](https://github.com/webdriverio/desktop-mobile/pull/726))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **biome**: flag barrel files outside package entry points (PR [#729](https://github.com/webdriverio/desktop-mobile/pull/729))

## [@wdio/native-mobile-core@1.2.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v1.2.0...wdio-native-mobile-core@v1.2.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

## [@wdio/native-spy@1.4.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v1.4.0...wdio-native-spy@v1.4.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

## [@wdio/native-types@2.6.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v2.6.0...wdio-native-types@v2.6.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))

### Fixed

- **dioxus**: pass the service-level windowLabel to the embedded driver (PR [#773](https://github.com/webdriverio/desktop-mobile/pull/773))
- **dioxus**: make the setup docs and errors match what v1 supports (embedded driver only) (PR [#703](https://github.com/webdriverio/desktop-mobile/pull/703))

## [@wdio/native-utils@2.8.1] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v2.8.0...wdio-native-utils@v2.8.1)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- **biome**: flag console in package source (PR [#726](https://github.com/webdriverio/desktop-mobile/pull/726))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))

### Fixed

- **tauri,electrobun**: name the right WebKitWebDriver package for each Linux distro (PR [#771](https://github.com/webdriverio/desktop-mobile/pull/771))

## [@wdio/react-native-service@1.0.0-next.3] - 2026-10-24

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.2...wdio-react-native-service@v1.0.0-next.3)

### Changed

- **deps**: update dependencies and keep the Tauri sync script on stable releases (PR [#759](https://github.com/webdriverio/desktop-mobile/pull/759))
- enforce coverage thresholds in every package's unit run (PR [#728](https://github.com/webdriverio/desktop-mobile/pull/728))
- **biome**: flag barrel files outside package entry points (PR [#729](https://github.com/webdriverio/desktop-mobile/pull/729))

## [@wdio/tauri-plugin@1.5.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-plugin@v1.4.0...wdio-tauri-plugin@v1.5.0)

### Changed

- **deps-dev**: bump the development-dependencies group with 6 updates (PR [#714](https://github.com/webdriverio/desktop-mobile/pull/714))
- **deps**: bump the cargo-dependencies group across 6 directories with 2 updates (PR [#715](https://github.com/webdriverio/desktop-mobile/pull/715))
- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- **rust**: run the Tauri and Dioxus driver tests in CI and ban Listener::once (PR [#705](https://github.com/webdriverio/desktop-mobile/pull/705))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps**: bump the cargo-dependencies group across 5 directories with 5 updates (PR [#700](https://github.com/webdriverio/desktop-mobile/pull/700))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps**: bump the cargo-dependencies group across 2 directories with 1 update (PR [#682](https://github.com/webdriverio/desktop-mobile/pull/682))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- **deps**: bump the cargo-dependencies group across 4 directories with 1 update (PR [#646](https://github.com/webdriverio/desktop-mobile/pull/646))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

## [@wdio/tauri-service@1.5.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-tauri-service@v1.4.0...wdio-tauri-service@v1.5.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **electron,tauri**: remove deprecated logging aliases, reduce test repetition (PR [#677](https://github.com/webdriverio/desktop-mobile/pull/677))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- import once in a beforeAll to fix the index.spec cold-import flake (PR [#662](https://github.com/webdriverio/desktop-mobile/pull/662))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

### Fixed

- **tauri**: evaluate tauri.execute on the session's own embedded port (PR [#702](https://github.com/webdriverio/desktop-mobile/pull/702) · closes [#694](https://github.com/webdriverio/desktop-mobile/issues/694))
- **tauri,electron,dioxus**: stop restoring mocks after the session is deleted (PR [#686](https://github.com/webdriverio/desktop-mobile/pull/686) · closes [#685](https://github.com/webdriverio/desktop-mobile/issues/685))
- **tauri**: guarantee teardown on failed standalone startup and await embedded cleanup (PR [#636](https://github.com/webdriverio/desktop-mobile/pull/636))

## [tauri-plugin-wdio-webdriver@1.5.0] - 2026-10-07

### Changed

- **deps**: bump the cargo-dependencies group across 6 directories with 2 updates (\#715)
- **release**: revert the unpublished \#642 release and fix standing-PR selection (\#707)
- **rust**: run the Tauri and Dioxus driver tests in CI and ban Listener::once (\#705)
- release 17 package(s) (\#642)
- **deps**: bump the cargo-dependencies group across 5 directories with 5 updates (\#700)
- **deps**: bump the cargo-dependencies group across 2 directories with 1 update (\#682)
- **deps**: bump the cargo-dependencies group across 4 directories with 1 update (\#646)

### Fixed

- **tauri**: wait for the window's actual state after a window change (\#706)
- **tauri**: stop the embedded driver panicking when a window event repeats (\#704)
- **tauri**: build the webdriver plugin against any Tauri 2 webview2-com (\#687)

## [@wdio/flutter-service@1.0.0-next.3] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-flutter-service@v1.0.0-next.2...wdio-flutter-service@v1.0.0-next.3)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **flutter**: execute is handler-only — drop the planned-eval framing ([#389](https://github.com/webdriverio/desktop-mobile/issues/389))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps**: bump the production-dependencies group across 1 directory with 16 updates (PR [#627](https://github.com/webdriverio/desktop-mobile/pull/627))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))
- update dependencies across multiple packages (incl. major versions) (PR [#585](https://github.com/webdriverio/desktop-mobile/pull/585))

## [@wdio/electrobun-service@0.3.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electrobun-service@v0.2.0...wdio-electrobun-service@v0.3.0)

### Added

- **electrobun**: parallel Linux workers & multiremote (PR [#635](https://github.com/webdriverio/desktop-mobile/pull/635))

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **electrobun**: lead deleteSessionBounded comment with what it does (PR [#675](https://github.com/webdriverio/desktop-mobile/pull/675))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- import once in a beforeAll to fix the index.spec cold-import flake (PR [#662](https://github.com/webdriverio/desktop-mobile/pull/662))
- **tauri,electrobun**: de-elevate Windows msedgedriver E2E via gsudo, reap orphaned Electrobun procs ([#542](https://github.com/webdriverio/desktop-mobile/issues/542)) (PR [#637](https://github.com/webdriverio/desktop-mobile/pull/637))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

### Fixed

- **electrobun**: reap spawned app when standalone onWorkerStart fails (PR [#666](https://github.com/webdriverio/desktop-mobile/pull/666) · closes [#658](https://github.com/webdriverio/desktop-mobile/issues/658))

## [@wdio/electron-service@10.4.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-electron-service@v10.3.0...wdio-electron-service@v10.4.0)

### Changed

- **deps-dev**: bump the development-dependencies group with 6 updates (PR [#714](https://github.com/webdriverio/desktop-mobile/pull/714))
- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **electron,tauri**: remove deprecated logging aliases, reduce test repetition (PR [#677](https://github.com/webdriverio/desktop-mobile/pull/677))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

### Fixed

- **tauri,electron,dioxus**: stop restoring mocks after the session is deleted (PR [#686](https://github.com/webdriverio/desktop-mobile/pull/686) · closes [#685](https://github.com/webdriverio/desktop-mobile/issues/685))
- **electron**: correct how the Electron version is passed to WebdriverIO (PR [#693](https://github.com/webdriverio/desktop-mobile/pull/693))
- **electron**: stop browser-mode dev server on standalone failure and cleanup (PR [#667](https://github.com/webdriverio/desktop-mobile/pull/667) · closes [#660](https://github.com/webdriverio/desktop-mobile/issues/660))

## [@wdio/native-cdp-bridge@1.3.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-cdp-bridge@v1.2.0...wdio-native-cdp-bridge@v1.3.0)

### Changed

- **deps-dev**: bump the development-dependencies group with 6 updates (PR [#714](https://github.com/webdriverio/desktop-mobile/pull/714))
- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- import once in a beforeAll to fix the index.spec cold-import flake (PR [#662](https://github.com/webdriverio/desktop-mobile/pull/662))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

## [@wdio/native-core@1.3.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-core@v1.2.0...wdio-native-core@v1.3.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **electron,tauri**: remove deprecated logging aliases, reduce test repetition (PR [#677](https://github.com/webdriverio/desktop-mobile/pull/677))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

## [@wdio/native-mobile-core@1.2.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-mobile-core@v1.1.0...wdio-native-mobile-core@v1.2.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))
- **react-native**: exercise iOS boot-cap defaults on the RN-iOS leg ([#428](https://github.com/webdriverio/desktop-mobile/issues/428)) (PR [#624](https://github.com/webdriverio/desktop-mobile/pull/624))
- update dependencies across multiple packages (incl. major versions) (PR [#585](https://github.com/webdriverio/desktop-mobile/pull/585))

### Fixed

- **react-native**: stop Metro on standalone cleanup/failure (native-mobile-core onComplete) (PR [#663](https://github.com/webdriverio/desktop-mobile/pull/663))
- **flutter**: unpin appium-flutter-driver, move to ^3.10.1 (PR [#622](https://github.com/webdriverio/desktop-mobile/pull/622) · closes [#604](https://github.com/webdriverio/desktop-mobile/issues/604))
- **mobile**: sync the xcuitest matrix row with the pinned driver (PR [#581](https://github.com/webdriverio/desktop-mobile/pull/581))

## [@wdio/native-spy@1.4.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-spy@v1.3.0...wdio-native-spy@v1.4.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

## [@wdio/native-types@2.6.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-types@v2.5.0...wdio-native-types@v2.6.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- **flutter**: execute is handler-only — drop the planned-eval framing ([#389](https://github.com/webdriverio/desktop-mobile/issues/389))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps**: bump the production-dependencies group across 1 directory with 16 updates (PR [#627](https://github.com/webdriverio/desktop-mobile/pull/627))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))

### Fixed

- **electron**: correct how the Electron version is passed to WebdriverIO (PR [#693](https://github.com/webdriverio/desktop-mobile/pull/693))
- **native-types**: model appium:* tuning keys on ReactNativeCapabilities (PR [#605](https://github.com/webdriverio/desktop-mobile/pull/605) · closes [#574](https://github.com/webdriverio/desktop-mobile/issues/574))

## [@wdio/native-utils@2.8.0] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-native-utils@v2.7.0...wdio-native-utils@v2.8.0)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- add \@repo/test-utils and migrate cold-import/defer/platform helpers (PR [#664](https://github.com/webdriverio/desktop-mobile/pull/664))
- align engines.node floor with the WDIO v9 requirement (>=18.20.0) (PR [#653](https://github.com/webdriverio/desktop-mobile/pull/653))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))

## [@wdio/react-native-service@1.0.0-next.2] - 2026-10-07

[Full Changelog](https://github.com/webdriverio/desktop-mobile/compare/wdio-react-native-service@v1.0.0-next.1...wdio-react-native-service@v1.0.0-next.2)

### Changed

- **release**: revert the unpublished [#642](https://github.com/webdriverio/desktop-mobile/issues/642) release and fix standing-PR selection (PR [#707](https://github.com/webdriverio/desktop-mobile/pull/707))
- release 17 package(s) (PR [#642](https://github.com/webdriverio/desktop-mobile/pull/642))
- **deps**: bump the production-dependencies group across 1 directory with 14 updates (PR [#698](https://github.com/webdriverio/desktop-mobile/pull/698))
- **deps-dev**: bump the development-dependencies group across 1 directory with 19 updates (PR [#699](https://github.com/webdriverio/desktop-mobile/pull/699))
- share standalone teardown helpers (failStartup, safeDeleteSession, boundedOnComplete) (PR [#678](https://github.com/webdriverio/desktop-mobile/pull/678) · closes [#668](https://github.com/webdriverio/desktop-mobile/issues/668))
- **deps-dev**: bump the development-dependencies group with 8 updates (PR [#681](https://github.com/webdriverio/desktop-mobile/pull/681))
- update deps (PR [#648](https://github.com/webdriverio/desktop-mobile/pull/648))
- **deps**: bump the production-dependencies group across 1 directory with 16 updates (PR [#627](https://github.com/webdriverio/desktop-mobile/pull/627))
- **deps-dev**: bump the development-dependencies group across 1 directory with 24 updates (PR [#628](https://github.com/webdriverio/desktop-mobile/pull/628))
- update dependencies across multiple packages (incl. major versions) (PR [#585](https://github.com/webdriverio/desktop-mobile/pull/585))

### Fixed

- **native-types**: model appium:* tuning keys on ReactNativeCapabilities (PR [#605](https://github.com/webdriverio/desktop-mobile/pull/605) · closes [#574](https://github.com/webdriverio/desktop-mobile/issues/574))
