# Parking entry and RFID consistency release — app 1.1.1

## Parking on Android

Opening Parking now starts in **Plan View**. Expo GL and the Three renderer are loaded only after selecting **3D View**. The plan keeps the same server geometry, slot selection, availability and role-controlled operations. Returning to a different account resets the view to the plan.

An import/render failure in the 3D JavaScript path offers **Return to Plan View**. Existing native GL release keep rules remain in the project. A JavaScript boundary cannot catch an Android process/native graphics abort, so real-device validation is still required for optional 3D. No actual crash log was available for the reported old APK; this release isolates the graphics path rather than claiming a confirmed native root cause.

## RFID record audit

Administrator RFID Inventory on web and mobile includes **Check RFID records**. This is a manual, read-only GET `/api/rfid/inventory/audit`, available only to active administrators. The report checks all tag records, including legacy records, and identifies:

- Hex UIDs that represent the same full value despite spaces, case, colons or hyphens.
- Multiple active assignments for a tag or vehicle.
- Active assignments referencing missing/unavailable tags, or carrying an unassignment timestamp.

Similar-looking prefixes, different complete UIDs, and historical/revoked assignment rows alone are not duplicates. The report never merges, deletes, revokes or reassigns anything. Detailed results are limited to 100 issue groups; group totals remain visible. Recheck after live changes before making a staff decision.

Server operators can run `php artisan rfid:audit --json` on the deployed backend to produce the same SELECT-only report. A report from a developer's configured database does not establish the deployed database's state. Do not commit reports containing real UIDs or applicant data.

## Duplicate prevention

Inventory registration and the legacy assignment flow now use the same UID matching rules for hexadecimal reader values. Existing formatted records are retained and reused when unambiguous. Non-hex legacy identifiers retain their punctuation. New canonical hex records remain covered by the existing unique tag UID index. If multiple records map to one UID, credential resolution denies access and requests administrator review rather than choosing one tag arbitrarily. Existing approval, issuance, vehicle and license rules still apply.

This release adds no database migrations and performs no automatic data cleanup. Any record repair requires a separate reviewed decision based on the audit and physical sticker check.

## Build and acceptance

Deploy the matching backend and website. App version is **1.1.1**; use the existing EAS `preview` profile and signing credentials:

```powershell
npx eas-cli@latest build --platform android --profile preview --clear-cache
```

Install the resulting APK and confirm Android App info reports 1.1.1. GitHub source changes and JavaScript bundle exports do not create or update an installed APK.

On the phone: sign in as Security, open Parking repeatedly, select a bay, refresh, leave/reopen the screen, and background/resume. Plan View should remain usable. Explicitly test optional 3D and returning to the plan. If the process still closes, capture the Android crash log with the phone model/build before attributing a root cause. In Admin Inventory, run the live RFID audit and physically compare complete UIDs for any reported group. Do not merge stickers merely because their prefixes look alike.
