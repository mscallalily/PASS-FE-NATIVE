# Native audit — December 1, 2026

## Changes

- Normalize the API origin, including configuration ending in `/api`, and provide the shared HTTPS staging URL in `.env.example`. Copy it into `.env.local` for local builds. Environment changes require rebuilding/restarting the app.
- Show the server's actual pending-account approval stage. Verified applicants whose server stage requires license review can view or correct their license submission. Parking services remain restricted until account approval.
- Refresh visible approval, license, vehicle, visitor, notification, operational and history data while the app is active, and refresh on return from the background. Most lists refresh every 15 seconds; active-account/profile and completed-license checks use 60 seconds. Existing parking snapshot freshness rules remain in place. This is polling, not instantaneous push delivery.
- Cancel obsolete requests and isolate account state so late responses cannot populate another session's inbox or records. Report unavailable parking status instead of incorrectly displaying “Not Parked.”
- Improve pending approval cards, Android back navigation, keyboard resizing, long navigation labels, dropdown safe-area spacing and close controls. History timestamps use Philippine Time.
- Reset private-document inspection when a replacement revision arrives. Match OR uploads to the API's image contract and remove the retired license classification selector.
- Align dependencies within Expo SDK 58 and apply compatible dependency security fixes. Upgrade guidance: [Expo SDK upgrades](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/).

## Software validation

Run `npm ci`, then `npm run validate`.

- TypeScript: passed.
- Jest: 32 suites, 226 tests passed, including approval transition, license correction eligibility, API origin normalization, foreground polling, account switching and private-document revision checks.
- Expo dependency compatibility: passed.
- Expo Doctor: 20/20 checks passed.
- Android and iOS production JavaScript/Hermes bundle exports: passed (`npx expo export --platform android --platform ios --max-workers 2`). These are bundles, not APK/IPA binaries.
- Repository security checks: 43 SDK/lock checks, 41 Expo tooling checks, and Forge signature/Expo signing/CSR regressions passed. Reviewed versions are Expo 58.1.0, CLI 58.1.22, config 58.0.13, and node-forge 1.4.4; the version assertions were updated while retaining the behavioral regressions.
- Static API route check: 57 direct native API call sites matched backend routes and HTTP methods. This does not execute every authenticated workflow.
- Live staging smoke check using the native API client: public departments returned 10 entries; unauthenticated `/me` returned HTTP 401. No private production records were read and no records were changed.

The workspace validation logs are stored under `outputs/native-full-audit-*` in the Codex workspace, outside this repository.

Run the additional security regressions with `node tools/security/Check-PassSdk58.cjs`, `node tools/security/Check-PassExpoTools.cjs`, and `node tools/security/Check-PassForge.cjs`. This audit supersedes the dependency version pins in the historical A09 SDK compatibility guide.

## Dependency advisory limits

The production dependency audit reports **0 critical, 0 high and 3 moderate** advisories in the Expo/fingerprint/minimatch build-tool chain. Development dependencies have additional advisories. The moderate chain requires an upstream compatible update; the audit's suggested forced Expo downgrade was not applied. See [the minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249). Do not describe this release as having zero dependency advisories.

## Device acceptance before release

Software checks and JavaScript bundle exports do not constitute an installed APK/IPA test. No Android phone/emulator, Java/adb or iOS simulator was available for this audit.

- Install a new build and verify Android back navigation, keyboard behavior, large text and safe areas on actual screens.
- Register a regular user with editable ID/license details; confirm Admin approval, returned-license correction, and vehicle OR/CR review across web and mobile.
- Check background/resume behavior, offline recovery, logout/account switching and notification read state.
- Exercise camera permission denial/retry, QR scanning, image/PDF picking, private document viewing, and SecureStore session recovery on-device.
- Verify physical RFID/gate integration separately. This native audit does not change firmware, station processes, backend deployment or Jenkins.
