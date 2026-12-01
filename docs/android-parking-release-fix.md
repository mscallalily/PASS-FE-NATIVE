# Android Parking release crash

Reported December 2, 2026: the installed APK closes when Security opens Parking. The screen mounts a Three.js/Expo GL scene by default.

The installed `expo-gl` 58.0.4 Android module ships no consumer ProGuard rules, while SDK 58 release builds enable R8. Its `GLView` constructor is created through reflection, and `GLContext.flush` is reached through JNI. This matches the documented [Expo SDK 58 GL release crash](https://github.com/expo/expo/issues/51948). A device crash log was not available, so this is a targeted fix for a matching upstream failure rather than a confirmed stack-trace diagnosis.

`plugins/withParkingGlReleaseFix.cjs` adds `-keep class expo.modules.gl.** { *; }` to the generated application ProGuard file during Android prebuild. The change preserves optimization for other packages, existing application rules, the interactive 3D/plan views, and Security authorization rules. The mod is idempotent and fails prebuild if the target cannot be read or written.

The EAS project link and preview APK API configuration are preserved. The app version is 1.0.1; preview builds increment the remote Android version code to support updating the installed APK with the same signing key.

## Verification and installation

- TypeScript and the 14 existing parking UI/geometry tests passed.
- Final combined validation: TypeScript, all 232 tests in 33 suites, and Expo dependency compatibility passed after the end-user diagnostic visibility changes.
- Regression coverage verifies plugin registration, preserved application rules, repeatable prebuild execution, and failure if the rules cannot be written.
- The actual Expo Android mod compiler applied the protection twice to generated template files without duplicating it; release Gradle includes that ProGuard file. Full Windows prebuild stalled in Expo's existing package-renaming step and was stopped. This is not a completed Gradle/APK build or a verified on-phone fix.
- A JavaScript export cannot validate R8 or device graphics. Install a newly built APK and test Security → Parking, both views, slot selection, area filters, refresh, and navigating away/back repeatedly. Verify other roles as well.

Build using `npx eas-cli@latest build --platform android --profile preview --clear-cache`. Reuse the existing EAS signing credentials. The previous APK cannot receive this native-build fix by reloading Expo Go. If the rebuilt APK still closes, collect Android logcat around the failure to identify the actual native exception before making further graphics changes.

## End-user parking text

Regular-user Home and parking views hide sensor-offline counts, detection diagnostics and sensor timestamps. They retain the server's verified availability counts, freshness checks and unavailable slot states. Authorized staff retain the technical details. Rendering the map diagnostics requires both a staff role and the server's staff-details flag; a flag alone cannot expose them to a regular user.
