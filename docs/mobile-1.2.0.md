# PASS Mobile 1.2.0

The mobile app targets https://pass-be.edu-nexus.org in both preview and production EAS profiles. No SIS key or webhook secret belongs in the app.

## Current backend workflows

- Registration now matches `school-directory-v1`: email-only SIS lookup and OTP, license/OR/CR uploads on one screen in any order, and read-only review with two acknowledgments and a password. Identity comes from SIS; extracted document fields are not submitted by the applicant. The backend makes the final activation decision.
- Registration does not assign or reserve an RFID sticker. The completion screen directs the owner to the PASS Admin office to claim the physical sticker.
- Visitor QR scanning and manually entered QR codes share the same lookup and authenticated Record Entry/Record Exit actions. Successful parking decisions queue OPEN for the gate PC; acknowledgments are tracked. The bridge in `--auto-close` mode closes according to its direction-specific passage sensor rules. Lookup alone never moves the barrier.
- SecureStore retains only the session ID and owner key. Failed draft restoration offers retry instead of creating another session. Passwords and document contents are not persisted there.
- `My documents` replaces the renewal request for an expired license, using `POST /api/my/documents/license`. Vehicle `Update OR/CR` uses `POST /api/my/documents/vehicle` with one or both images and the vehicle ID. Validity and document details are read by the server.
- Staff Registered Vehicles supports signed vehicle selection, supervised manual entry/exit, and a one-time `Open boom barrier` action after successful confirmation. It uses the current manual-passage API and follows command acknowledgments; the app never sends fabricated RFID reader events.

## Parking crash and APK

The last finished EAS Android build before this update was version 1.0.1, build code 3 (December 2). Later source fixes had not been included in that APK. Version 1.2.0 retains Plan View on Parking entry, lazy-loads native GL only for an explicit 3D request, and preserves the Expo GL release keep rules and Plan View fallback. Expo-recommended patch updates align the native packages.

A JavaScript boundary cannot catch an Android process abort. No phone crash log was available. Install the new APK over the old app using the existing signing key and verify: open Parking repeatedly, select a slot, refresh, navigate away/back, background/resume, explicitly try 3D, and return to Plan View. If it still closes, collect device logcat rather than assuming a cause.

## Validation

- TypeScript, 254 tests in 39 suites, and Expo dependency compatibility pass.
- Android Metro export and EAS preview APK build are verified separately from tests.
- The backend tests for the matching manual opening endpoint passed previously (8 tests, 124 assertions).

Build with the existing EAS project and credentials: `eas build --platform android --profile preview --clear-cache`. The preview profile increments the remote Android version code. Source updates alone do not update an installed APK.
